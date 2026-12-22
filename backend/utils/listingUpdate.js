// Only accepting a request may set 'filled', so an owner's status change must never match
// a filled row. Putting the guard in the update itself avoids a read-then-write race.
function guardFilledStatus(query, values) {
    return values.status === undefined ? query : query.neq('status', 'filled');
}

module.exports = { guardFilledStatus };
