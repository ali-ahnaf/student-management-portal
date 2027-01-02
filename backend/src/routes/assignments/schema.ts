import Joi from 'joi';

const assignmentFields = {
 title: Joi.string().max(150).pattern(/\S/).required().messages({
    'any.required': 'title is required',
    'string.base': 'title must be a non-empty string',
    'string.empty': 'title must be a non-empty string',
    'string.pattern.base': 'title must be a non-empty string',
    'string.max': 'title must be at most 150 characters',
  }),
  description: Joi.string().max(10000).allow('').messages({
    'string.base': 'description must be a string',
    'string.max': 'description must be at most 10000 characters',
  }), 
  due_at: Joi.string().isoDate().required().messages({
    'any.required': 'due_at is required',
    'string.base': 'due_at must be an ISO 8601 date-time',
    'string.empty': 'due_at must be an ISO 8601 date-time',
    'string.isoDate': 'due_at must be an ISO 8601 date-time',
  }),

  max_marks: Joi.number().integer().min(1).required().messages({
    'any.required': 'max_marks is required',
    'number.base': 'max_marks must be a positive integer',
    'number.integer': 'max_marks must be a positive integer',
    'number.min': 'max_marks must be a positive integer',
  }),
  is_team: Joi.boolean().required().messages({
    'any.required': 'is_team is required',
    'boolean.base': 'is_team must be true or false',
  }),
  submission_type: Joi.string().valid('link', 'file').required().messages({
    'any.required': 'submission_type is required',
    'any.only': 'submission_type must be either link or file',
    'string.base': 'submission_type must be either link or file',
    'string.empty': 'submission_type must be either link or file',
  }),
   

  hard_cutoff_at: Joi.string()
    .isoDate()
    .allow(null)
    .optional(),
  
};

export const createAssignmentSchema = Joi.object({
  semester_id: Joi.number().integer().min(1).messages({
    'number.base': 'semester_id must be a positive integer',
    'number.integer': 'semester_id must be a positive integer',
    'number.min': 'semester_id must be a positive integer',
  }),
  
  
  ...assignmentFields,
   late_penalty_percent_per_day: Joi.number()
  .min(0)
  .max(100)
  .default(0)
  .messages({
  'number.min': 'late_penalty_percent_per_day',
  'number.max': 'late_penalty_percent_per_day',
  'number.base': 'late_penalty_percent_per_day',
}),
}).unknown(true).custom((value, helpers) => {
  if (
    value.hard_cutoff_at &&
    Date.parse(value.hard_cutoff_at) <= Date.parse(value.due_at)
  ) {
    return helpers.error('any.custom');
  }

  return value;
}).messages({
  'any.custom': 'hard_cutoff_at must be after due_at',
});
const updateAssignmentFields = {
  ...assignmentFields,
  title: assignmentFields.title.optional(),
  due_at: assignmentFields.due_at.optional(),
  max_marks: assignmentFields.max_marks.optional(),
  is_team: assignmentFields.is_team.optional(),
  submission_type: assignmentFields.submission_type.optional(),
  late_penalty_percent_per_day: Joi.number()
    .min(0)
    .max(100)
    .optional()
  
  .messages({
  'number.min': 'late_penalty_percent_per_day',
  'number.max': 'late_penalty_percent_per_day',
  'number.base': 'late_penalty_percent_per_day',
}),
};

export const updateAssignmentSchema = Joi.object(updateAssignmentFields)
  .unknown(true)
  .custom((value, helpers) => {
    if (
      value.hard_cutoff_at && value.due_at&&
      Date.parse(value.hard_cutoff_at) <= Date.parse(value.due_at)
    ) {
      return helpers.error('any.custom');
    }

    return value;
  })
  .messages({
    'any.custom': 'hard_cutoff_at must be after due_at',
  });