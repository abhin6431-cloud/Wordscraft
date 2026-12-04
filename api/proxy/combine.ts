import {
  handleVercelJsonRoute,
  processCombinePayload,
  type VercelLikeRequest,
  type VercelLikeResponse,
} from '../../src/server/craftApiService.ts';

export default async function handler(
  req: VercelLikeRequest,
  res: VercelLikeResponse
): Promise<void> {
  await handleVercelJsonRoute(req, res, {
    allowedMethod: 'POST',
    handler: (body) => processCombinePayload(body, true),
  });
}
