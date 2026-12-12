// The client signs the user out on a 401, so only a real rejection of the token may
// count. 429 is a 4xx but says nothing about the token.
function isAuthRejection(error) {
  const status = error?.status;
  return typeof status === 'number' && status >= 400 && status < 500 && status !== 429;
}

const AUTH_UNAVAILABLE_MESSAGE = 'Authentication service unavailable. Please try again.';

module.exports = { isAuthRejection, AUTH_UNAVAILABLE_MESSAGE };
