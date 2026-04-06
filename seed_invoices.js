const db = require('./src/config/db');

async function seedInvoices() {
  try {
    // Get active tenancies (tenant-room relationships)
    const [tenancies] = await db.query(`
      SELECT 
        t.id, t.tenant_id, t.room_id,
        u.id as u_id, u.name as tenant_name,
        r.id as r_id, r.room_number,
        b.id as building_id, b.name as building_name
      FROM tenancies t
      JOIN users u ON t.tenant_id = u.id
      JOIN rooms r ON t.room_id = r.id
      JOIN buildings b ON r.building_id = b.id
      WHERE t.status IN ('active', 'ongoing')
      LIMIT 5
    `);

    if (tenancies.length === 0) {
      console.log('No active tenancies found. Creating invoices for first 5 rooms with first tenant...');
      
      const [rooms] = await db.query(`
        SELECT r.id, r.room_number, b.name as building_name
        FROM rooms r
        JOIN buildings b ON r.building_id = b.id
        LIMIT 5
      `);
      
      const [firstUser] = await db.query('SELECT id, name FROM users LIMIT 1');
      
      if (rooms.length === 0 || firstUser.length === 0) {
        console.log('Not enough data to create invoices');
        return;
      }
      
      // Use this data below
      tenancies.length = 0;
      for (let room of rooms) {
        tenancies.push({
          tenant_id: firstUser[0].id,
          tenant_name: firstUser[0].name,
          room_id: room.id,
          room_number: room.room_number,
          building_name: room.building_name
        });
      }
    }

    const currentDate = new Date();
    const month = currentDate.getMonth() + 1;
    const year = currentDate.getFullYear();

    let invoiceCount = 0;

    // Create invoices for each tenancy
    for (let i = 0; i < tenancies.length; i++) {
      const tenancy = tenancies[i];

      const rentAmount = 500 + Math.random() * 200; // $500-$700 rent
      const utilityAmount = 50 + Math.random() * 50; // $50-$100 utilities
      const totalAmount = rentAmount + utilityAmount;

      await db.query(
        `INSERT INTO invoices (room_id, tenant_id, month, year, rent_amount, utility_amount, total_amount, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'unpaid')`,
        [tenancy.room_id, tenancy.tenant_id, month, year, Math.round(rentAmount * 100) / 100, Math.round(utilityAmount * 100) / 100, Math.round(totalAmount * 100) / 100]
      );

      invoiceCount++;
      console.log(`✓ Created invoice #${invoiceCount} - Room ${tenancy.room_number} (${tenancy.building_name}) - ${tenancy.tenant_name}`);
    }

    // Create one paid invoice for demonstration
    if (tenancies.length > 0) {
      const tenancy = tenancies[0];
      const rentAmount = 600;
      const utilityAmount = 75;
      const totalAmount = rentAmount + utilityAmount;

      const [invoiceResult] = await db.query(
        `INSERT INTO invoices (room_id, tenant_id, month, year, rent_amount, utility_amount, total_amount, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'paid')`,
        [tenancy.room_id, tenancy.tenant_id, month - 1 || 12, month === 1 ? year - 1 : year, rentAmount, utilityAmount, totalAmount]
      );

      const invoiceId = invoiceResult.insertId;

      // Create payment for the paid invoice
      const paymentDate = new Date();
      paymentDate.setDate(paymentDate.getDate() - 5);

      await db.query(
        `INSERT INTO payments (invoice_id, room_id, tenant_id, amount, payment_type, method, status, payment_date)
         VALUES (?, ?, ?, ?, 'rent', 'bank', 'paid', ?)`,
        [invoiceId, tenancy.room_id, tenancy.tenant_id, totalAmount, paymentDate.toISOString().split('T')[0]]
      );

      console.log(`✓ Created PAID invoice for previous month - Room ${tenancy.room_number}`);
    }

    console.log(`\n✅ Successfully seeded ${invoiceCount + 1} invoices!`);
    process.exit(0);
  } catch (err) {
    console.error('Error seeding invoices:', err);
    process.exit(1);
  }
}

seedInvoices();
