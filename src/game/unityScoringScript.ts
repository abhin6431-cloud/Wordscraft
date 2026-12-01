export const UNITY_SCORING_CSHARP = `// ============================================================================
// File: PlayerScoringSystem.cs
// Target: Unity 2022.3 LTS / Unity 6 (Android & iOS - Google Play Standards)
// Dependencies: TextMeshPro (TMPro), System.Security.Cryptography
// ============================================================================
#nullable enable
using System;
using System.IO;
using System.Security.Cryptography;
using System.Text;
using TMPro;
using UnityEngine;

namespace AeroVault.Gameplay.Scoring
{
    /// <summary>
    /// Immutable value-type snapshot emitted to UI listeners.
    /// Using a readonly struct eliminates heap allocations on every score update.
    /// </summary>
    public readonly struct ScoreSnapshot
    {
        public readonly int CurrentScore;
        public readonly int HighScore;
        public readonly int ComboCount;
        public readonly int Multiplier;
        public readonly float ComboRemainingNormalized;
        public readonly uint SequenceId;

        public ScoreSnapshot(
            int currentScore,
            int highScore,
            int comboCount,
            int multiplier,
            float comboRemainingNormalized,
            uint sequenceId)
        {
            CurrentScore = currentScore;
            HighScore = highScore;
            ComboCount = comboCount;
            Multiplier = multiplier;
            ComboRemainingNormalized = comboRemainingNormalized;
            SequenceId = sequenceId;
        }
    }

    /// <summary>
    /// Serializable payload written to Application.persistentDataPath.
    /// Never stored in unverified PlayerPrefs or hardcoded paths.
    /// </summary>
    [Serializable]
    internal sealed class SignedScoreRecord
    {
        public int highScore;
        public long updatedUtcTicks;
        public uint sequence;
        public string hmacHex = string.Empty;
    }

    /// <summary>
    /// Google Play quality-compliant Player Scoring & Combo Multiplier Controller.
    /// - Zero Update() UI polling: UI updates strictly via events & cached StringBuilder.
    /// - Zero per-frame heap allocations (pre-sized StringBuilder + char buffer).
    /// - Full null-check guards, try-catch isolation, and HMAC-SHA256 verification.
    /// </summary>
    [DisallowMultipleComponent]
    public sealed class PlayerScoringSystem : MonoBehaviour
    {
        [Header("Scoring Bounds & Combo Rules")]
        [SerializeField, Min(1)] private int maxPointsPerEvent = 2500;
        [SerializeField, Min(1)] private int maxScoreCap = 999_999_999;
        [SerializeField, Min(1)] private int hitsPerMultiplierTier = 4;
        [SerializeField, Range(1, 10)] private int maxMultiplier = 5;
        [SerializeField, Min(0.5f)] private float comboWindowSeconds = 3.6f;

        [Header("Optional Direct TMP_Text Binding (Zero-Alloc Char Buffer)")]
        [SerializeField] private TMP_Text? scoreLabel;
        [SerializeField] private TMP_Text? multiplierLabel;

        // --------------------------------------------------------------------
        // [SECURITY DATA FLOW - INTERNAL AUTHORITATIVE STATE]
        // These fields are private and never exposed as mutable public properties.
        // External scripts can only submit bounded score events via TryAddScore().
        // --------------------------------------------------------------------
        private int _currentScore;
        private int _highScore;
        private int _comboCount;
        private int _multiplier = 1;
        private float _comboTimer;
        private uint _sequenceId;
        private bool _isDirtySave;

        // Fixed ring buffer for deduplicating gameplay event IDs (prevents replay/double-trigger)
        private readonly int[] _recentEventIds = new int[32];
        private int _eventRingCursor;

        // Pre-allocated buffers to eliminate GC pressure on mobile frames
        private readonly StringBuilder _scoreBuilder = new StringBuilder(16);
        private readonly char[] _charBuffer = new char[16];
        private readonly StringBuilder _multBuilder = new StringBuilder(6);
        private readonly char[] _multCharBuffer = new char[6];

        // Dynamic platform-agnostic paths resolved at Awake() (no hardcoded paths)
        private string _saveFilePath = string.Empty;
        private string _tempSaveFilePath = string.Empty;
        private byte[] _hmacKeyBytes = Array.Empty<byte>();

        // Event-driven broadcast so HUD components never poll inside Update()
        public event Action<ScoreSnapshot>? OnScoreChanged;

        public int CurrentScore => _currentScore;
        public int HighScore => _highScore;
        public int Multiplier => _multiplier;

        private void Awake()
        {
            try
            {
                // [SECURITY DATA FLOW - STEP 1: PATH & KEY INITIALIZATION]
                // Resolve persistent storage dynamically via UnityEngine.Application.
                // Never hardcode "/sdcard/..." or desktop paths.
                string rootDir = Application.persistentDataPath;
                if (string.IsNullOrEmpty(rootDir))
                {
                    throw new InvalidOperationException("Application.persistentDataPath is unavailable.");
                }

                _saveFilePath = Path.Combine(rootDir, "aero_vault_score.json");
                _tempSaveFilePath = Path.Combine(rootDir, "aero_vault_score.tmp");

                // Derive device-bound HMAC key from app identifier + deviceUniqueIdentifier
                // (In live multiplayer/leaderboards, combine with server-issued session nonce.)
                string keySeed = string.Concat(
                    Application.identifier,
                    ":",
                    SystemInfo.deviceUniqueIdentifier,
                    ":AV_SCORE_V1");
                _hmacKeyBytes = SHA256.HashData(Encoding.UTF8.GetBytes(keySeed));

                LoadVerifiedHighScore();
                RenderBoundLabelsZeroAlloc();
            }
            catch (Exception ex)
            {
                // Fail safely without crashing startup; fall back to in-memory zeroed score
                Debug.LogError($"[PlayerScoringSystem] Awake initialization fallback: {ex.Message}");
                _highScore = 0;
            }
        }

        private void Update()
        {
            // Mobile optimization: Early-out immediately when no combo timer is active.
            // Zero allocations, zero string formatting, zero GetComponent calls.
            if (_comboCount <= 0)
            {
                return;
            }

            _comboTimer -= Time.deltaTime;
            if (_comboTimer <= 0f)
            {
                _comboTimer = 0f;
                _comboCount = 0;
                _multiplier = 1;
                BroadcastSnapshotSafe();
                RenderBoundLabelsZeroAlloc();
            }
        }

        /// <summary>
        /// [SECURITY DATA FLOW - STEP 2: UNTRUSTED TRIGGER -> SANITIZED MUTATION]
        /// Accepts a gameplay event ID and base points, validates bounds, prevents
        /// duplicate event replay, advances combo state, and emits a readonly snapshot.
        /// </summary>
        public bool TryAddScore(int eventInstanceId, int rawBasePoints, bool advancesCombo = true)
        {
            try
            {
                // 1. Validate caller arguments rigorously
                if (eventInstanceId <= 0 || rawBasePoints <= 0)
                {
                    return false;
                }

                // 2. Reject replayed event IDs using O(1)-bounded fixed array scan (no LINQ/allocs)
                for (int i = 0; i < _recentEventIds.Length; i++)
                {
                    if (_recentEventIds[i] == eventInstanceId)
                    {
                        return false;
                    }
                }
                _recentEventIds[_eventRingCursor] = eventInstanceId;
                _eventRingCursor = (_eventRingCursor + 1) % _recentEventIds.Length;

                // 3. Clamp raw points to server/design-approved ceiling
                int clampedBase = rawBasePoints > maxPointsPerEvent ? maxPointsPerEvent : rawBasePoints;

                // 4. Advance combo multiplier deterministically
                if (advancesCombo)
                {
                    _comboCount++;
                    _comboTimer = comboWindowSeconds;
                    int computedTier = 1 + (_comboCount / hitsPerMultiplierTier);
                    _multiplier = computedTier > maxMultiplier ? maxMultiplier : computedTier;
                }

                // 5. Overflow-safe arithmetic via long promotion before capping
                long delta = (long)clampedBase * _multiplier;
                long candidateTotal = _currentScore + delta;
                _currentScore = candidateTotal > maxScoreCap ? maxScoreCap : (int)candidateTotal;
                _sequenceId++;

                if (_currentScore > _highScore)
                {
                    _highScore = _currentScore;
                    _isDirtySave = true;
                }

                // 6. Emit readonly value-type snapshot and refresh bound TMP labels without GC
                RenderBoundLabelsZeroAlloc();
                BroadcastSnapshotSafe();
                return true;
            }
            catch (Exception ex)
            {
                Debug.LogError($"[PlayerScoringSystem] TryAddScore exception caught: {ex.Message}");
                return false;
            }
        }

        public void BreakCombo()
        {
            if (_comboCount == 0 && _multiplier == 1)
            {
                return;
            }

            _comboCount = 0;
            _comboTimer = 0f;
            _multiplier = 1;
            RenderBoundLabelsZeroAlloc();
            BroadcastSnapshotSafe();
        }

        public void ResetRunScore(bool persistIfDirty = true)
        {
            if (persistIfDirty && _isDirtySave)
            {
                SaveVerifiedHighScore();
            }

            _currentScore = 0;
            _comboCount = 0;
            _comboTimer = 0f;
            _multiplier = 1;
            _sequenceId++;
            Array.Clear(_recentEventIds, 0, _recentEventIds.Length);
            _eventRingCursor = 0;

            RenderBoundLabelsZeroAlloc();
            BroadcastSnapshotSafe();
        }

        private void OnApplicationPause(bool pauseStatus)
        {
            if (pauseStatus && _isDirtySave)
            {
                SaveVerifiedHighScore();
            }
        }

        private void OnDestroy()
        {
            if (_isDirtySave)
            {
                SaveVerifiedHighScore();
            }
            OnScoreChanged = null;
        }

        /// <summary>
        /// [SECURITY DATA FLOW - STEP 3: ISOLATED EVENT BROADCAST]
        /// Invokes each listener inside a try-catch so a faulty UI subscriber
        /// never interrupts gameplay state or corrupts score persistence.
        /// </summary>
        private void BroadcastSnapshotSafe()
        {
            Action<ScoreSnapshot>? handler = OnScoreChanged;
            if (handler == null)
            {
                return;
            }

            float normalizedCombo = comboWindowSeconds > 0f
                ? Mathf.Clamp01(_comboTimer / comboWindowSeconds)
                : 0f;

            ScoreSnapshot snapshot = new ScoreSnapshot(
                _currentScore,
                _highScore,
                _comboCount,
                _multiplier,
                normalizedCombo,
                _sequenceId);

            foreach (Delegate subscriber in handler.GetInvocationList())
            {
                try
                {
                    ((Action<ScoreSnapshot>)subscriber).Invoke(snapshot);
                }
                catch (Exception ex)
                {
                    Debug.LogWarning($"[PlayerScoringSystem] Listener threw safely: {ex.Message}");
                }
            }
        }

        /// <summary>
        /// Zero-allocation TextMeshPro update using SetCharArray().
        /// Avoids string.ToString() garbage on mobile frame budgets.
        /// </summary>
        private void RenderBoundLabelsZeroAlloc()
        {
            if (scoreLabel != null)
            {
                _scoreBuilder.Clear();
                _scoreBuilder.Append(_currentScore);
                int len = Mathf.Min(_scoreBuilder.Length, _charBuffer.Length);
                _scoreBuilder.CopyTo(0, _charBuffer, 0, len);
                scoreLabel.SetCharArray(_charBuffer, 0, len);
            }

            if (multiplierLabel != null)
            {
                _multBuilder.Clear();
                _multBuilder.Append('x');
                _multBuilder.Append(_multiplier);
                int len = Mathf.Min(_multBuilder.Length, _multCharBuffer.Length);
                _multBuilder.CopyTo(0, _multCharBuffer, 0, len);
                multiplierLabel.SetCharArray(_multCharBuffer, 0, len);
            }
        }

        /// <summary>
        /// [SECURITY DATA FLOW - STEP 4: SIGNED ATOMIC PERSISTENCE]
        /// Computes HMAC-SHA256 over canonical fields, writes to a temporary file,
        /// and atomically replaces the target file to prevent corruption on crash.
        /// </summary>
        public void SaveVerifiedHighScore()
        {
            if (string.IsNullOrEmpty(_saveFilePath) || _hmacKeyBytes.Length == 0)
            {
                return;
            }

            try
            {
                long utcTicks = DateTime.UtcNow.Ticks;
                string signature = ComputeHmacHex(_highScore, utcTicks, _sequenceId);

                SignedScoreRecord record = new SignedScoreRecord
                {
                    highScore = _highScore,
                    updatedUtcTicks = utcTicks,
                    sequence = _sequenceId,
                    hmacHex = signature
                };

                string json = JsonUtility.ToJson(record, prettyPrint: false);
                File.WriteAllText(_tempSaveFilePath, json, Encoding.UTF8);

                if (File.Exists(_saveFilePath))
                {
                    File.Replace(_tempSaveFilePath, _saveFilePath, destinationBackupFileName: null);
                }
                else
                {
                    File.Move(_tempSaveFilePath, _saveFilePath);
                }

                _isDirtySave = false;
            }
            catch (Exception ex)
            {
                Debug.LogWarning($"[PlayerScoringSystem] Save failed safely: {ex.Message}");
            }
        }

        private void LoadVerifiedHighScore()
        {
            if (string.IsNullOrEmpty(_saveFilePath) || !File.Exists(_saveFilePath))
            {
                _highScore = 0;
                return;
            }

            try
            {
                string json = File.ReadAllText(_saveFilePath, Encoding.UTF8);
                if (string.IsNullOrWhiteSpace(json))
                {
                    _highScore = 0;
                    return;
                }

                SignedScoreRecord? record = JsonUtility.FromJson<SignedScoreRecord>(json);
                if (record == null || string.IsNullOrEmpty(record.hmacHex))
                {
                    _highScore = 0;
                    return;
                }

                if (record.highScore < 0 || record.highScore > maxScoreCap)
                {
                    _highScore = 0;
                    return;
                }

                string expectedHex = ComputeHmacHex(
                    record.highScore,
                    record.updatedUtcTicks,
                    record.sequence);

                byte[] actualBytes = Encoding.ASCII.GetBytes(record.hmacHex);
                byte[] expectedBytes = Encoding.ASCII.GetBytes(expectedHex);

                // Constant-time comparison prevents timing side-channel verification leaks
                if (!CryptographicOperations.FixedTimeEquals(actualBytes, expectedBytes))
                {
                    Debug.LogWarning("[PlayerScoringSystem] Score integrity check failed. Quarantining.");
                    _highScore = 0;
                    return;
                }

                _highScore = record.highScore;
            }
            catch (Exception ex)
            {
                Debug.LogWarning($"[PlayerScoringSystem] Load fallback to 0: {ex.Message}");
                _highScore = 0;
            }
        }

        private string ComputeHmacHex(int highScore, long utcTicks, uint sequence)
        {
            string canonicalPayload = $"{highScore}|{utcTicks}|{sequence}";
            byte[] payloadBytes = Encoding.UTF8.GetBytes(canonicalPayload);
            using var hmac = new HMACSHA256(_hmacKeyBytes);
            byte[] digest = hmac.ComputeHash(payloadBytes);
            return Convert.ToHexString(digest);
        }
    }
}
`;

export const SECURITY_DATA_FLOW_STEPS = [
  {
    step: '01',
    title: 'Untrusted Gameplay Trigger to Bounded Sanitization',
    detail:
      'Every collectible or graze passes an explicit eventInstanceId and rawBasePoints into TryAddScore(). Negative, non-positive, or out-of-range payloads are rejected, and a 32-slot fixed ring buffer blocks duplicate replay triggers with zero heap allocations.',
  },
  {
    step: '02',
    title: 'Authoritative In-Memory State Mutation',
    detail:
      'CurrentScore, HighScore, and Multiplier remain strictly private fields. Multiplied deltas are promoted to 64-bit long integers before clamping against maxScoreCap to eliminate integer overflow exploits.',
  },
  {
    step: '03',
    title: 'Isolated Value-Type Broadcast & Zero-GC UI Binding',
    detail:
      'BroadcastSnapshotSafe() emits a readonly struct (ScoreSnapshot) on the stack and wraps every delegate invocation in try-catch so a faulty UI subscriber cannot freeze gameplay. Bound TMP_Text labels update via pre-allocated char[] buffers.',
  },
  {
    step: '04',
    title: 'HMAC-SHA256 Signing & Atomic Persistence',
    detail:
      'High scores are serialized with JsonUtility to Application.persistentDataPath via a temp file + File.Replace atomic swap, signed with HMAC-SHA256 and verified using CryptographicOperations.FixedTimeEquals on startup.',
  },
] as const;

export const MOBILE_PERF_NOTES = [
  {
    title: 'Zero Update() Polling & Early-Out',
    detail:
      'Update() returns immediately when no combo is active, never touches GetComponent, and never formats UI strings per frame.',
  },
  {
    title: 'Pre-Allocated StringBuilder & Char Buffers',
    detail:
      'Score and multiplier readouts write into fixed-capacity StringBuilder and char[] buffers via TMP_Text.SetCharArray(), eliminating per-frame GC spikes.',
  },
  {
    title: 'Modern Unity & .NET APIs Only',
    detail:
      'Uses TextMeshPro (TMP_Text), System.Security.Cryptography.HMACSHA256, CryptographicOperations.FixedTimeEquals, and Path.Combine(Application.persistentDataPath, ...). Zero hardcoded paths or legacy UnityEngine.UI.Text.',
  },
  {
    title: 'Crash-Proof Exception Isolation',
    detail:
      'Awake, TryAddScore, file I/O, JSON parsing, and event listener dispatch each isolate failures inside try-catch blocks with safe fallbacks.',
  },
] as const;
