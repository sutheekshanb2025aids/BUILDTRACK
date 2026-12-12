export function successResponse(response, { status = 200, message, data, meta }) {
  const body = { success: true, message, data };
  if (meta) body.meta = meta;
  return response.status(status).json(body);
}
