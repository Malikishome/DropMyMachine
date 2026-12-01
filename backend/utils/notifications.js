const { isUuid } = require('./requestValidation');

const NOTIFICATION_TYPES = ['new_match', 'request_accepted', 'new_message'];

function requireText(value, field) {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new Error(`${field} is required`);
  }
  return value.trim();
}

// In-app paths only: "//host" and "/\host" are read by browsers as another origin.
function isInAppPath(value) {
  return typeof value === 'string' && value.startsWith('/') && !value.startsWith('//') && !value.includes('\\');
}

function buildNotification({ userId, type, title, body, link } = {}) {
  if (!isUuid(userId)) {throw new Error('userId must be a valid id');}
  if (!NOTIFICATION_TYPES.includes(type)) {throw new Error('type is not a notification type');}
  if (link != null && !isInAppPath(link)) {throw new Error('link must be an in-app path');}
  return {
    user_id: userId,
    type,
    title: requireText(title, 'title'),
    body: requireText(body, 'body'),
    link: link ?? null,
  };
}

module.exports = { NOTIFICATION_TYPES, buildNotification };
