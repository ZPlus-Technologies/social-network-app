const { ApiError } = require('../utils/errors');
/** validate(zodSchema) — parses req.body, 422 with field details on failure. */
const validate = (schema) => (req, res, next) => {
  const r = schema.safeParse(req.body || {});
  if (!r.success) return next(new ApiError(422, 'Validation failed', r.error.issues.map(i => ({ field: i.path.join('.'), message: i.message }))));
  req.body = r.data; next();
};
module.exports = { validate };
