// Never hand getUser an empty token: it falls back to the client's stored session.
function bearerToken(header) {
  const match = /^Bearer +(\S+)$/i.exec(header ?? '');
  return match ? match[1] : null;
}

module.exports = { bearerToken };
