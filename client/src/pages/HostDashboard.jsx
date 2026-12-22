import { useState } from 'react';
import ListingFormModal from '../components/ListingFormModal.jsx';
import PendingRequestsPanel from '../components/PendingRequestsPanel.jsx';
import { countByStatus } from '../requestStatus.js';

function StatCard({ label, value, caption }) {
  return (
    <div className="rounded-card border border-border bg-surface p-4">
      <div className="text-[11px] font-semibold uppercase tracking-wide text-muted mb-2">
        {label}
      </div>
      <div className="text-2xl font-bold text-text">{value}</div>
      <div className="text-xs text-faint mt-1">{caption}</div>
    </div>
  );
}

function capitalize(value) {
  return value ? value.charAt(0).toUpperCase() + value.slice(1) : value;
}

function HostDashboard({
  profile,
  myListings,
  myListingsLoading,
  myListingsError,
  onMyListingsRetry,
  onCreateListing,
  onUpdateListing,
  requests,
  requestsLoading,
  requestsError,
  onRequestsRetry,
  onRespondToRequest,
}) {
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [editingListing, setEditingListing] = useState(null);
  const [togglingId, setTogglingId] = useState(null);
  const [actionError, setActionError] = useState(null);
  const counts = requests ? countByStatus(requests) : null;
  const requestTotal = requests ? requests.length : null;
  const firstName = profile?.full_name?.split(' ')[0] || 'there';
  const activeCount = myListings
    ? myListings.filter((listing) => listing.status === 'active').length
    : 0;
  const subtitle = myListingsLoading
    ? 'Loading your listings...'
    : myListingsError
    ? 'Manage your listings'
    : `${activeCount} active listing${activeCount === 1 ? '' : 's'}`;

  const togglePause = async (listing) => {
    setActionError(null);
    setTogglingId(listing.id);
    try {
      await onUpdateListing(listing.id, {
        status: listing.status === 'paused' ? 'active' : 'paused',
      });
    } catch (err) {
      setActionError(err.message);
    } finally {
      setTogglingId(null);
    }
  };

  return (
    <div>
      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-xl font-bold text-text">Good morning, {firstName}</h1>
          <p className="text-sm text-muted mt-1">{subtitle}</p>
        </div>
        <button
          type="button"
          onClick={() => setShowCreateForm(true)}
          className="bg-accent text-accent-ink rounded-control px-4 py-2 text-sm font-semibold hover:bg-accent-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          + New listing
        </button>
      </div>

      <PendingRequestsPanel
        requests={requests}
        loading={requestsLoading}
        error={requestsError}
        onRetry={onRequestsRetry}
        onRespond={onRespondToRequest}
      />

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mt-6">
        <StatCard label="Views" value="—" caption="Last 30 days" />
        <StatCard label="Requests" value={requestTotal ?? '—'} caption="All time" />
        <StatCard label="Accepted" value={counts?.accepted ?? '—'} caption="All time" />
        <StatCard
          label="Trust level"
          value={`${profile?.trust_level ?? 1} of 4`}
          caption="Verification coming soon"
        />
      </div>

      <div className="mt-6">
        <h2 className="text-sm font-bold text-text mb-3">Your listings</h2>

        {actionError && (
          <p
            role="alert"
            className="mb-3 rounded-control border border-danger/30 bg-danger-surface px-3 py-2 text-sm text-danger"
          >
            {actionError}
          </p>
        )}

        {myListingsLoading && (
          <div className="rounded-card border border-border bg-surface p-6">
            <p className="text-sm text-muted">Loading your listings...</p>
          </div>
        )}

        {!myListingsLoading && myListingsError && (
          <div className="rounded-card border border-border bg-surface p-6">
            <p className="text-sm text-muted mb-3">{myListingsError}</p>
            <button
              type="button"
              onClick={onMyListingsRetry}
              className="bg-accent text-accent-ink rounded-control px-4 py-2 text-sm hover:bg-accent-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              Retry
            </button>
          </div>
        )}

        {!myListingsLoading && !myListingsError && myListings.length === 0 && (
          <div className="rounded-card border border-border bg-surface p-6">
            <p className="text-sm text-muted">You don&apos;t have any listings yet.</p>
          </div>
        )}

        {!myListingsLoading && !myListingsError && myListings.length > 0 && (
          <div className="rounded-card border border-border bg-surface overflow-hidden">
            <table className="w-full text-left">
              <thead>
                <tr className="text-[11px] font-semibold uppercase tracking-wide text-muted">
                  <th className="px-4 py-3">Listing</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Views</th>
                  <th className="px-4 py-3">Requests</th>
                  <th className="px-4 py-3">Actions</th>
                </tr>
              </thead>
              <tbody>
                {myListings.map((listing) => {
                  const isActive = listing.status === 'active';
                  const isPaused = listing.status === 'paused';
                  const canToggle = isActive || isPaused;
                  return (
                    <tr key={listing.id} className="border-t border-border">
                      <td className="px-4 py-3">
                        <div className="text-sm font-semibold text-text">
                          {capitalize(listing.machine_type)} · {listing.city}
                        </div>
                        <div className="text-xs text-muted">
                          {listing.foot_traffic
                            ? `${capitalize(listing.foot_traffic)} traffic`
                            : ''}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                            isActive
                              ? 'bg-success/10 text-success'
                              : 'bg-surface-raised text-faint'
                          }`}
                        >
                          {isActive ? 'Active' : isPaused ? 'Paused' : 'Filled'}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-sm text-muted">—</td>
                      <td className="px-4 py-3 text-sm text-muted">—</td>
                      <td className="px-4 py-3">
                        <button
                          type="button"
                          onClick={() => setEditingListing(listing)}
                          className="text-xs text-accent hover:text-accent-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-control mr-3 cursor-pointer"
                        >
                          Edit
                        </button>
                        {canToggle && (
                          <button
                            type="button"
                            onClick={() => togglePause(listing)}
                            disabled={togglingId === listing.id}
                            className="text-xs text-accent hover:text-accent-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-control cursor-pointer disabled:cursor-not-allowed disabled:opacity-55"
                          >
                            {isPaused ? 'Resume' : 'Pause'}
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {showCreateForm && (
        <ListingFormModal
          onClose={() => setShowCreateForm(false)}
          onSubmit={async (payload, photoChange, { savedListing, onPhotoStep }) => {
            if (savedListing) {
              await onUpdateListing(savedListing.id, payload, photoChange, onPhotoStep);
            } else {
              await onCreateListing(payload, photoChange, onPhotoStep);
            }
            setShowCreateForm(false);
          }}
        />
      )}

      {editingListing && (
        <ListingFormModal
          listing={editingListing}
          onClose={() => setEditingListing(null)}
          onSubmit={async (payload, photoChange, { onPhotoStep }) => {
            await onUpdateListing(editingListing.id, payload, photoChange, onPhotoStep);
            setEditingListing(null);
          }}
        />
      )}
    </div>
  );
}

export default HostDashboard;
