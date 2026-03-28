const path = require('path');
const root = 'D:\\Rentals-dev\\rentals-api';

const files = [
    'src/middleware/auth.middleware',
    'src/routes/role.route',
    'src/routes/user.route',
    'src/routes/user_profile.route',
    'src/routes/auth.route',
    'src/routes/building.route',
    'src/routes/room.route',
    'src/routes/tenancy.route',
    'src/routes/invoice.route',
    'src/routes/payment.route',
    'src/routes/maintenance.route',
    'src/routes/stats.route',
    'src/routes/booking.route',
    'src/routes/notification.route',
    'src/routes/permission.route',
    'src/routes/tracking.route'
];

files.forEach(file => {
    try {
        console.log(`Testing ${file}...`);
        require(path.join(root, file));
        console.log(`PASS: ${file}`);
    } catch (err) {
        console.error(`FAIL: ${file}`);
        console.error(err.message);
        console.error(err.stack);
    }
});
