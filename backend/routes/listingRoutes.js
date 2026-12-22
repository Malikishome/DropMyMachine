const express = require('express');
const router = express.Router();
const supabase = require('../config/db');
const authMiddleware = require('../middleware/authMiddleware');
const { bearerToken } = require('../utils/bearerToken');
const roleMiddleware = require('../middleware/roleMiddleware');
const { validateListing } = require('../utils/listingValidation');
const { parseListingQuery, escapeLike } = require('../utils/listingQuery');
const { canSeeAddress, withAddressIfAllowed } = require('../utils/addressReveal');
const { guardFilledStatus } = require('../utils/listingUpdate');
const userClient = require('../config/userClient');
const { parsePhotoUpload } = require('../utils/photoUpload');
const { processListingPhoto, photoObjectPath } = require('../utils/photoProcessing');

router.get('/', async (req, res) => {
    const { machineTypes, footTraffic, city } = parseListingQuery(req.query);

    try {
        let query = supabase.from('listings')
            .select('id, user_id, machine_type, location_type, city, description, foot_traffic, status, photo_url, created_at')
            .neq('status', 'paused');
        if (city) {
            query = query.ilike('city', `%${escapeLike(city)}%`);
        }
        if (machineTypes.length > 0) {
            query = query.in('machine_type', machineTypes);
        }
        if (footTraffic) {
            query = query.eq('foot_traffic', footTraffic);
        }
        const { data, error } = await query;
        if (error) {return res.status(400).json({ message: error.message });}
        res.json({ listings: data });
    } catch (error) {
        console.error('Error fetching listings:', error);
        res.status(500).json({ message: 'Internal server error' });
    }
});


router.get('/mine', authMiddleware, async (req, res) => {
    try {
        const { data, error } = await supabase.from('listings')
            .select('id, user_id, machine_type, location_type, city, address, description, foot_traffic, status, photo_url, created_at')
            .eq('user_id', req.user.id);
        if (error) {return res.status(400).json({ message: error.message });}
        res.json({ listings: data });
    } catch (error) {
        console.error('Error fetching my listings:', error);
        res.status(500).json({ message: 'Internal server error' });
    }
});

router.post('/', authMiddleware, roleMiddleware('location_owner'), async (req, res) => {
    const { errors, values } = validateListing(req.body);
    if (Object.keys(errors).length > 0) {
        return res.status(400).json({ message: 'Invalid listing', errors });
    }
    try {
        const { data, error } = await supabase.from('listings').insert([
            { ...values, status: 'active', user_id: req.user.id }
        ]).select();
        if (error) {return res.status(400).json({ message: error.message });}
        if (!data || data.length === 0) return res.status(201).json({ message: 'Listing created successfully' })
            res.status(201).json({ listing: data[0] })
    } catch (error) {
        console.error('Error creating listing:', error);
        res.status(500).json({ message: 'Internal server error' });
    }
});

async function viewerFromRequest(req) {
    const token = bearerToken(req.headers.authorization);
    if (!token) {return null;}
    const { data: { user } } = await supabase.auth.getUser(token);
    return user;
}

async function acceptedOperatorIdsFor(listingId, viewerId) {
    if (!viewerId) {return [];}
    const { data } = await supabase.from('requests')
        .select('operator_id')
        .eq('listing_id', listingId)
        .eq('operator_id', viewerId)
        .eq('status', 'accepted')
        .maybeSingle();
    return data ? [data.operator_id] : [];
}

router.get('/:id', async (req, res) => {
    const { id } = req.params;
    try {
        const { data, error } = await supabase.from('listings')
            .select('id, user_id, machine_type, location_type, city, address, description, foot_traffic, status, photo_url, created_at')
            .eq('id', id)
            .single();
        if (error) {return res.status(404).json({ message: 'Listing not found' });}

        const viewer = await viewerFromRequest(req);
        const allowed = canSeeAddress({
            viewerId: viewer?.id,
            ownerId: data.user_id,
            acceptedOperatorIds: await acceptedOperatorIdsFor(id, viewer?.id),
        });

        res.json({ listing: withAddressIfAllowed(data, allowed) });
    } catch (error) {
        console.error('Error fetching listing:', error);
        res.status(500).json({ message: 'Internal server error' });
    }
});

async function ownsListing(listingId, userId) {
    const { data } = await supabase.from('listings')
        .select('id').eq('id', listingId).eq('user_id', userId).maybeSingle();
    return Boolean(data);
}

router.put('/:id', authMiddleware, roleMiddleware('location_owner'), async (req, res) => {
    const { id } = req.params;
    const { errors, values } = validateListing(req.body, { partial: true });
    if (Object.keys(errors).length > 0) {
        return res.status(400).json({ message: 'Invalid listing', errors });
    }
    try {
        const { data, error } = await guardFilledStatus(
            supabase.from('listings').update(values).eq('id', id).eq('user_id', req.user.id),
            values,
        ).select();
        if (error) {return res.status(400).json({ message: error.message });}
        if (!data || data.length === 0) {
            if (values.status !== undefined && await ownsListing(id, req.user.id)) {
                return res.status(409).json({ message: 'A filled listing cannot be reopened or paused' });
            }
            return res.status(404).json({ message: 'Listing not found' });
        }
        res.json({ listing: data[0] });
    } catch (error) {
        console.error('Error updating listing:', error);
        res.status(500).json({ message: 'Internal server error' });
    }
});

const LISTING_COLUMNS = 'id, user_id, machine_type, location_type, city, address, description, foot_traffic, status, photo_url, created_at';
const PHOTO_BUCKET = 'listing-photos';

const photoStorage = (req) => userClient(bearerToken(req.headers.authorization)).storage.from(PHOTO_BUCKET);

async function removePhotoObject(req) {
    const { error } = await photoStorage(req).remove([photoObjectPath(req.user.id, req.params.id)]);
    if (error) {throw error;}
}

async function storePhoto(req, jpeg) {
    const storage = photoStorage(req);
    const path = photoObjectPath(req.user.id, req.params.id);
    const { error } = await storage.upload(path, jpeg, { contentType: 'image/jpeg', upsert: true });
    if (error) {throw error;}
    // The path is reused on replace, so the version query keeps caches from serving the old photo.
    return `${storage.getPublicUrl(path).data.publicUrl}?v=${Date.now()}`;
}

router.post('/:id/photo', authMiddleware, roleMiddleware('location_owner'), parsePhotoUpload, async (req, res) => {
    const { id } = req.params;
    try {
        const { data: owned, error: ownedError } = await supabase.from('listings')
            .select('id').eq('id', id).eq('user_id', req.user.id).maybeSingle();
        if (ownedError) {return res.status(400).json({ message: ownedError.message });}
        if (!owned) {return res.status(404).json({ message: 'Listing not found' });}

        const processed = await processListingPhoto(req.file.buffer);
        if (!processed.ok) {return res.status(415).json({ message: processed.message });}

        const photoUrl = await storePhoto(req, processed.jpeg);
        const { data, error } = await supabase.from('listings')
            .update({ photo_url: photoUrl })
            .eq('id', id)
            .eq('user_id', req.user.id)
            .select(LISTING_COLUMNS);
        if (error) {return res.status(400).json({ message: error.message });}
        res.json({ listing: data[0] });
    } catch (error) {
        console.error('Error uploading listing photo:', error);
        res.status(500).json({ message: 'Could not save the photo' });
    }
});

router.delete('/:id/photo', authMiddleware, roleMiddleware('location_owner'), async (req, res) => {
    const { id } = req.params;
    try {
        const { data: owned, error: ownedError } = await supabase.from('listings')
            .select('id').eq('id', id).eq('user_id', req.user.id).maybeSingle();
        if (ownedError) {return res.status(400).json({ message: ownedError.message });}
        if (!owned) {return res.status(404).json({ message: 'Listing not found' });}

        await removePhotoObject(req);
        const { data, error } = await supabase.from('listings')
            .update({ photo_url: null })
            .eq('id', id)
            .eq('user_id', req.user.id)
            .select(LISTING_COLUMNS);
        if (error) {return res.status(400).json({ message: error.message });}
        res.json({ listing: data[0] });
    } catch (error) {
        console.error('Error removing listing photo:', error);
        res.status(500).json({ message: 'Could not remove the photo' });
    }
});

router.delete('/:id', authMiddleware, async (req, res) => {
    const { id } = req.params;
    try {
        const { data, error } = await supabase.from('listings')
            .delete()
            .eq('id', id)
            .eq('user_id', req.user.id)
            .select();
        if (error) {return res.status(400).json({ message: error.message });}
        if (!data || data.length === 0) {return res.status(404).json({ message: 'Listing not found' });}
        await removePhotoObject(req).catch((storageError) => {
            console.error('Orphaned listing photo after delete:', storageError);
        });
        res.json({ message: 'Listing deleted successfully' });
    } catch (error) {
        console.error('Error deleting listing:', error);
        res.status(500).json({ message: 'Internal server error' });
    }
});

module.exports = router;