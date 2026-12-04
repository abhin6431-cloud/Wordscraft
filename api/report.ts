import {
  handleVercelJsonRoute,
  processReportPayload,
  type VercelLikeRequest,
  type VercelLikeResponse,
} from '../src/server/craftApiService.ts';

export default async function handler(
  req: VercelLikeRequest,
  res: VercelLikeResponse
): Promise<void> {
  await handleVercelJsonRoute(req, res, {
    allowedMethod: 'POST',
    handler: (body) => processReportPayload(body),
  });
}
