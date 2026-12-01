const express = require('express');
const router = express.Router();
const supabase = require('../config/db');
const authMiddleware = require('../middleware/authMiddleware');
const { isUuid } = require('../utils/requestValidation');

const NOTIFICATION_FIELDS = 'id, type, title, body, link, read, created_at';
const LIST_LIMIT = 20;

router.use(authMiddleware);

// Unread first, then newest. unread_count covers every unread row, not just the page shown.
router.get('/', async (req, res) => {
    try {
        const [list, unread] = await Promise.all([
            supabase.from('notifications')
                .select(NOTIFICATION_FIELDS)
                .eq('user_id', req.user.id)
                .order('read', { ascending: true })
                .order('created_at', { ascending: false })
                .limit(LIST_LIMIT),
            supabase.from('notifications')
                .select('id', { count: 'exact', head: true })
                .eq('user_id', req.user.id)
                .eq('read', false),
        ]);
        const error = list.error || unread.error;
        if (error) {return res.status(400).json({ message: error.message });}
        res.json({ notifications: list.data, unread_count: unread.count });
    } catch (error) {
        console.error('Error fetching notifications:', error);
        res.status(500).json({ message: 'Internal server error' });
    }
});

router.put('/read-all', async (req, res) => {
    try {
        const { data, error } = await supabase.from('notifications')
            .update({ read: true })
            .eq('user_id', req.user.id)
            .eq('read', false)
            .select('id');
        if (error) {return res.status(400).json({ message: error.message });}
        res.json({ updated: data.length });
    } catch (error) {
        console.error('Error marking notifications read:', error);
        res.status(500).json({ message: 'Internal server error' });
    }
});

// Scoped by user_id so someone else's row looks the same as a missing one.
router.put('/:id/read', async (req, res) => {
    if (!isUuid(req.params.id)) {return res.status(400).json({ message: 'Invalid notification id' });}
    try {
        const { data, error } = await supabase.from('notifications')
            .update({ read: true })
            .eq('id', req.params.id)
            .eq('user_id', req.user.id)
            .select(NOTIFICATION_FIELDS);
        if (error) {return res.status(400).json({ message: error.message });}
        if (!data.length) {return res.status(404).json({ message: 'Notification not found' });}
        res.json({ notification: data[0] });
    } catch (error) {
        console.error('Error marking notification read:', error);
        res.status(500).json({ message: 'Internal server error' });
    }
});

module.exports = router;
