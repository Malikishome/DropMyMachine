// The single rule for who may see a listing's exact address: its owner, or an
// operator whose request on it was accepted. Everyone else gets the key omitted.
function canSeeAddress({ viewerId, ownerId, acceptedOperatorIds = [] }) {
  if (!viewerId) return false;
  return viewerId === ownerId || acceptedOperatorIds.includes(viewerId);
}

// An absent key means "not allowed"; null means "allowed, but the host left it blank".
function withAddressIfAllowed(listing, allowed) {
  const { address, ...rest } = listing;
  return allowed ? { ...rest, address: address ?? null } : rest;
}

module.exports = { canSeeAddress, withAddressIfAllowed };
