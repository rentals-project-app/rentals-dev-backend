const path = require('path');
const root = 'D:\\Rentals-dev\\rentals-api';

function check(name, file) {
    try {
        console.log(`Testing ${name}...`);
        require(path.join(root, file));
        console.log(`PASS: ${name}`);
    } catch (err) {
        console.error(`FAIL: ${name}`);
        console.error(err);
        // Don't exit yet, check others
    }
}

check('auth.middleware', 'src/middleware/auth.middleware');
check('role.route', 'src/routes/role.route');
check('user.route', 'src/routes/user.route');
check('tenancy.route', 'src/routes/tenancy.route');
check('notification.route', 'src/routes/notification.route');
check('permission.route', 'src/routes/permission.route');
