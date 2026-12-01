import { getProfile } from './users.service.js';

/** GET /me: the logged-in user. */
export async function getMe(req, res) {
  res.json(await getProfile(req.user.id));
}
