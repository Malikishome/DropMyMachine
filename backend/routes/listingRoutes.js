const express = require('express');
const router = express.Router();
const supabase = require('../config/db');
const authMiddleware = require('../middleware/authMiddleware');
const { bearerToken } = require('../utils/bearerToken');
const roleMiddleware = require('../middleware/roleMiddleware');
const { validateListing } = require('../utils/listingValidation');
const { parseListingQuery, escapeLike } = require('../utils/listingQuery');
const { canSeeAddress, withAddressIfAllowed } = require('../utils/addressReveal');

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

router.put('/:id', authMiddleware, roleMiddleware('location_owner'), async (req, res) => {
    const { id } = req.params;
    const { errors, values } = validateListing(req.body, { partial: true });
    if (Object.keys(errors).length > 0) {
        return res.status(400).json({ message: 'Invalid listing', errors });
    }
    try {
        const { data, error } = await supabase.from('listings')
            .update(values)
            .eq('id', id)
            .eq('user_id', req.user.id)
            .select();
        if (error) {return res.status(400).json({ message: error.message });}
        if (!data || data.length === 0) {return res.status(404).json({ message: 'Listing not found' });}
        res.json({ listing: data[0] });
    } catch (error) {
        console.error('Error updating listing:', error);
        res.status(500).json({ message: 'Internal server error' });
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
        res.json({ message: 'Listing deleted successfully' });
    } catch (error) {
        console.error('Error deleting listing:', error);
        res.status(500).json({ message: 'Internal server error' });
    }
});

module.exports = router;