import { useCallback, useEffect, useMemo, useState } from 'react';
import { Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/useAuth.js';
import DashboardLayout from '../components/DashboardLayout.jsx';
import NotificationBell from '../components/NotificationBell.jsx';
import SendRequestModal from '../components/SendRequestModal.jsx';
import { createAuthFetch, loadResource, sendRequest } from '../api.js';

const OPERATOR_NAV = [
  { label: 'Dashboard', to: '/dashboard' },
  { label: 'Browse listings', to: '/dashboard/browse' },
  { label: 'My requests' },
  { label: 'Messages' },
  { label: 'Saved' },
  { label: 'Settings' },
];

const HOST_NAV = [
  { label: 'Dashboard', to: '/dashboard' },
  { label: 'My listings' },
  { label: 'Requests' },
  { label: 'Messages' },
  { label: 'Settings' },
];

function Dashboard() {
  const { session, logout } = useAuth();
  const navigate = useNavigate();
  const token = session?.access_token;
  const authFetch = useMemo(
    () => createAuthFetch({ token, onUnauthorized: logout }),
    [token, logout],
  );

  const [profile, setProfile] = useState(null);
  const [profileLoading, setProfileLoading] = useState(true);
  const [profileError, setProfileError] = useState(null);

  const fetchProfile = useCallback(
    (signal) =>
      loadResource(authFetch, '/api/profile/me', {
        signal,
        fallback: "Couldn't load your profile",
        onData: (data) => setProfile(data.profile),
        onError: setProfileError,
        onSettled: () => setProfileLoading(false),
      }),
    [authFetch],
  );

  useEffect(() => {
    const controller = new AbortController();
    fetchProfile(controller.signal);
    return () => controller.abort();
  }, [fetchProfile]);

  const handleRetry = () => {
    setProfileLoading(true);
    setProfileError(null);
    fetchProfile();
  };

  const [myListings, setMyListings] = useState(null);
  const [myListingsLoading, setMyListingsLoading] = useState(true);
  const [myListingsError, setMyListingsError] = useState(null);

  const fetchMyListings = useCallback(
    (signal) =>
      loadResource(authFetch, '/api/listings/mine', {
        signal,
        fallback: "Couldn't load your listings",
        onData: (data) => setMyListings(data.listings || []),
        onError: setMyListingsError,
        onSettled: () => setMyListingsLoading(false),
      }),
    [authFetch],
  );

  useEffect(() => {
    if (!profile || profile.role === 'operator') return undefined;
    const controller = new AbortController();
    fetchMyListings(controller.signal);
    return () => controller.abort();
  }, [profile, fetchMyListings]);

  const handleMyListingsRetry = () => {
    setMyListingsLoading(true);
    setMyListingsError(null);
    fetchMyListings();
  };

  const saveListing = async (method, path, payload) => {
    const { res, data } = await sendRequest(authFetch, `/api/listings${path}`, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const error = new Error(data.message || "Couldn't save the listing");
      error.fieldErrors = data.errors;
      throw error;
    }
    return data.listing;
  };

  const photoRequest = async (id, options) => {
    const { res, data } = await sendRequest(authFetch, `/api/listings/${id}/photo`, options);
    if (!res.ok) throw new Error(data.message || "Couldn't update the photo");
    return data.listing;
  };

  const uploadListingPhoto = (id, file) => {
    const body = new FormData();
    body.append('photo', file);
    return photoRequest(id, { method: 'POST', body });
  };

  const removeListingPhoto = (id) => photoRequest(id, { method: 'DELETE' });

  const saveListingWithPhoto = async (method, path, payload, photoChange, onPhotoStep) => {
    const listing = await saveListing(method, path, payload);
    if (photoChange) {
      onPhotoStep?.();
      try {
        await (photoChange.file
          ? uploadListingPhoto(listing.id, photoChange.file)
          : removeListingPhoto(listing.id));
      } catch (err) {
        await fetchMyListings();
        const partial = new Error(`Listing saved, but the photo failed: ${err.message}`, {
          cause: err,
        });
        partial.savedListing = listing;
        throw partial;
      }
    }
    await fetchMyListings();
  };

  const handleCreateListing = (payload, photoChange, onPhotoStep) =>
    saveListingWithPhoto('POST', '', payload, photoChange, onPhotoStep);
  const handleUpdateListing = (id, payload, photoChange, onPhotoStep) =>
    saveListingWithPhoto('PUT', `/${id}`, payload, photoChange, onPhotoStep);

  const [myRequests, setMyRequests] = useState(null);
  const [myRequestsLoading, setMyRequestsLoading] = useState(true);
  const [myRequestsError, setMyRequestsError] = useState(null);
  const [requestingListing, setRequestingListing] = useState(null);

  const fetchMyRequests = useCallback(
    (signal) =>
      loadResource(authFetch, '/api/requests', {
        signal,
        fallback: "Couldn't load your requests",
        onData: (data) => setMyRequests(data.requests || []),
        onError: setMyRequestsError,
        onSettled: () => setMyRequestsLoading(false),
      }),
    [authFetch],
  );

  useEffect(() => {
    if (!profile) return undefined;
    const controller = new AbortController();
    fetchMyRequests(controller.signal);
    return () => controller.abort();
  }, [profile, fetchMyRequests]);

  const handleMyRequestsRetry = () => {
    setMyRequestsLoading(true);
    setMyRequestsError(null);
    fetchMyRequests();
  };

  const handleSubmitRequest = async ({ message }) => {
    const { res, data } = await sendRequest(authFetch, '/api/requests', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ listing_id: requestingListing.id, message }),
    });
    // 409 means a request already exists, so the card should read as sent either way.
    if (!res.ok && res.status !== 409) {
      const error = new Error(data.message || "Couldn't send your request");
      error.fieldErrors = data.errors;
      throw error;
    }
    setRequestingListing(null);
    await fetchMyRequests();
  };

  const handleRespondToRequest = async (id, status) => {
    const { res, data } = await sendRequest(authFetch, `/api/requests/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    });
    // Refetch even on failure: a 409 means the row on screen is stale.
    await Promise.all([fetchMyRequests(), status === 'accepted' ? fetchMyListings() : null]);
    if (!res.ok) throw new Error(data.message || "Couldn't update the request");
  };

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  if (profileLoading) {
    return (
      <div className="min-h-screen bg-bg p-8">
        <p className="text-muted">Loading your dashboard...</p>
      </div>
    );
  }

  if (profileError) {
    return (
      <div className="min-h-screen bg-bg p-8">
        <p className="text-muted mb-4">{profileError}</p>
        <button
          onClick={handleRetry}
          className="bg-accent text-accent-ink rounded-control px-4 py-2 hover:bg-accent-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          Retry
        </button>
      </div>
    );
  }

  const isOperator = profile?.role === 'operator';
  const hostPlanLabel =
    myListingsLoading || myListingsError
      ? '— of 1 listing in use'
      : `${myListings.length} of 1 listing in use`;

  return (
    <DashboardLayout
      navItems={isOperator ? OPERATOR_NAV : HOST_NAV}
      planLabel={isOperator ? '— of 5 request slots free' : hostPlanLabel}
      onLogout={handleLogout}
      headerActions={<NotificationBell authFetch={authFetch} />}
    >
      <Outlet
        context={{
          profile,
          myListings,
          myListingsLoading,
          myListingsError,
          onMyListingsRetry: handleMyListingsRetry,
          onCreateListing: handleCreateListing,
          onUpdateListing: handleUpdateListing,
          myRequests,
          myRequestsLoading,
          myRequestsError,
          onMyRequestsRetry: handleMyRequestsRetry,
          onSendRequest: setRequestingListing,
          onRespondToRequest: handleRespondToRequest,
        }}
      />
      {requestingListing && (
        <SendRequestModal
          listing={requestingListing}
          onSubmit={handleSubmitRequest}
          onClose={() => setRequestingListing(null)}
        />
      )}
    </DashboardLayout>
  )
}

export default Dashboard;
