export const validate = (schema) => (req, _res, next) => {
  const parsed = schema.parse({
    body: req.body,
    query: req.query,
    params: req.params,
  });

  if (parsed.body !== undefined) req.body = parsed.body;
  req.validated = parsed;
  next();
};
