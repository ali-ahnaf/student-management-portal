import Joi from 'joi';

export const rubricItemSchema = Joi.object({
  // Pattern instead of .trim() because convert: false rejects untrimmed strings instead of trimming them.
  name: Joi.string()
    .pattern(/\S/)
    .required()
    .messages({
      'any.required': 'name is required',
      'string.base': 'name must be a string',
      'string.empty': 'name is required',
      'string.pattern.base': 'name is required',
    }),
  max_marks: Joi.number()
    .greater(0)
    .max(100)
    .custom((value: number, helpers) => {
      if (!Number.isInteger(value * 2)) {
        return helpers.error('number.halfStep');
      }
      return value;
    })
    .required()
    .messages({
      'any.required': 'max_marks is required',
      'number.base': 'max_marks must be a number',
      'number.greater': 'max_marks must be greater than 0',
      'number.max': 'max_marks must be at most 100',
      'number.halfStep': 'max_marks must be a multiple of 0.5',
    }),
});

export const rubricItemValidateOptions = {
  abortEarly: true,
  convert: false,
  errors: { wrap: { label: false } },
} as const;
