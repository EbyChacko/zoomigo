const MAX_PHOTO_BYTES = 4 * 1024 * 1024;
const MAX_MULTIPART_BYTES = MAX_PHOTO_BYTES + 64 * 1024;

export async function readChildForm(request) {
  const contentType = request.headers.get('content-type') ?? '';
  if (!contentType.startsWith('multipart/form-data;') || !request.body)
    throw Response.json(
      { error: 'Send a multipart child profile form.' },
      { status: 415 },
    );
  const tooLarge = () =>
    Response.json(
      { error: 'The child profile upload is too large.' },
      { status: 413 },
    );
  if (Number(request.headers.get('content-length')) > MAX_MULTIPART_BYTES)
    throw tooLarge();
  let bytes = 0;
  const limited = request.body.pipeThrough(
    new TransformStream({
      transform(chunk, controller) {
        bytes += chunk.byteLength;
        if (bytes > MAX_MULTIPART_BYTES) throw tooLarge();
        controller.enqueue(chunk);
      },
    }),
  );
  try {
    return await new Response(limited, {
      headers: { 'content-type': contentType },
    }).formData();
  } catch (error) {
    if (error instanceof Response) throw error;
    if (bytes > MAX_MULTIPART_BYTES) throw tooLarge();
    throw Response.json(
      { error: 'The child profile form could not be read.' },
      { status: 400 },
    );
  }
}

export async function validateChildPhoto(photo) {
  if (!(photo instanceof File) || !photo.size) return;
  if (photo.size > MAX_PHOTO_BYTES)
    throw Response.json(
      { error: 'The child photo must be smaller than 4 MB.' },
      { status: 413 },
    );
  const bytes = new Uint8Array(await photo.slice(0, 12).arrayBuffer());
  const startsWith = (signature, offset = 0) =>
    signature.every((value, index) => bytes[index + offset] === value);
  const valid =
    (photo.type === 'image/jpeg' && startsWith([255, 216, 255])) ||
    (photo.type === 'image/png' &&
      startsWith([137, 80, 78, 71, 13, 10, 26, 10])) ||
    (photo.type === 'image/webp' &&
      startsWith([82, 73, 70, 70]) &&
      startsWith([87, 69, 66, 80], 8));
  if (!valid)
    throw Response.json(
      { error: 'Use a valid JPG, PNG, or WebP photo.' },
      { status: 400 },
    );
}
