import {
  getHealthPayload,
  handleVercelJsonRoute,
  type VercelLikeRequest,
  type VercelLikeResponse,
} from '../src/server/craftApiService.ts';

export default async function handler(
  req: VercelLikeRequest,
  res: VercelLikeResponse
): Promise<void> {
  await handleVercelJsonRoute(req, res, {
    allowedMethod: 'GET',
    handler: () => getHealthPayload(),
  });
}
