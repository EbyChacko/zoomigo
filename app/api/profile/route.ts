import { jsonError, requireAppUser } from '@/lib/server-auth';

export async function GET() {
  try {
    return Response.json(await requireAppUser());
  } catch (error) {
    return jsonError(error);
  }
}
