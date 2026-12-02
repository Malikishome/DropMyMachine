const { buildAcceptedNotification } = require('./notifications');

// Best effort: the accept has already happened, so a failure here is logged, never thrown.
async function notifyRequestAccepted(client, { operatorId, listing } = {}) {
  try {
    const row = buildAcceptedNotification({ operatorId, listing });
    const { error } = await client.from('notifications').insert([row]);
    if (error) {
      console.error('notifyRequestAccepted: insert failed:', error.message);
      return { ok: false };
    }
    return { ok: true };
  } catch (err) {
    console.error('notifyRequestAccepted failed:', err.message);
    return { ok: false };
  }
}

module.exports = { notifyRequestAccepted };
