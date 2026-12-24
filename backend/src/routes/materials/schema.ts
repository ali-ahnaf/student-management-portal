import Joi from 'joi';

export const materialFields = {
  category: Joi.string().trim().min(1).required().messages({
    'any.required': 'category is required',
    'string.empty': 'category is required',
    'string.min': 'category is required',
  }),
  title: Joi.string().trim().min(1).required().messages({
    'any.required': 'title is required',
    'string.empty': 'title is required',
    'string.min': 'title is required',
  }),
  url: Joi.string()
    .trim()
    .uri({ scheme: ['https'] })
    .max(2048)
    .custom((value: string, helpers) => {
      try {
        const parsed = new URL(value);
        if (parsed.protocol !== 'https:' || !parsed.hostname) {
          return helpers.error('string.uriCustomScheme');
        }
        return value;
      } catch {
        return helpers.error('string.uri');
      }
    })
    .required()
    .messages({
      'any.required': 'url is required',
      'string.empty': 'url is required',
      'string.uriCustomScheme': 'url must start with https://',
      'string.uri': 'url must start with https://',
    }),
};
