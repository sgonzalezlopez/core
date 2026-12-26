'use strict';

module.exports = identity => ({[identity.includes('@') ? 'email' : 'username']: identity, active: true});
