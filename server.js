// =========================
//  SCHOLARSHIP PORTAL BACKEND
// =========================

const express = require('express');
const path = require('path');
const session = require('express-session');
const mysql = require('mysql2');
const multer = require('multer');
const fs = require('fs');

const app = express();

// =========================
//  MySQL CONFIG
// =========================
const dbConfig = {
  host: 'localhost',
  user: 'root',
  password: 'tanmay@123',
  database: 'scholarship_db'
};

const pool = mysql.createPool(dbConfig).promise();

// =========================
//  EXPRESS SETUP
// =========================
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.use('/public', express.static(path.join(__dirname, 'public')));
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

app.use(express.static(path.join(__dirname, 'public')));
app.use('/public', express.static(path.join(__dirname, 'public')));

app.use(express.static("public"));
// =========================
//  SESSION
// =========================
app.use(session({
  secret: 'change_this_secret_key',
  resave: false,
  saveUninitialized: false
}));

// =========================
//  MULTER CONFIG
// =========================
const uploadsDir = path.join(__dirname, 'uploads');
if (!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir);

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadsDir),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname);
    const fname = Date.now() + '-' + Math.round(Math.random() * 1e9) + ext;
    cb(null, fname);
  }
});

const upload = multer({ storage });

// =========================
//  DELETE DOCUMENT (STUDENT)
// =========================
app.post('/edit/:id/delete-file', async (req, res) => {
  const appId = req.params.id;
  const filePath = req.body.filePath;

  try {
    const [rows] = await pool.execute(
      'SELECT doc_paths, status FROM applications WHERE id = ?',
      [appId]
    );

    if (!rows.length) return res.redirect('/edit/' + appId);

    if (rows[0].status === 'approved') {
      return res.send('Cannot delete document after approval.');
    }

    let files = [];
    try {
      files = JSON.parse(rows[0].doc_paths || '[]');
    } catch {}

    const updatedFiles = files.filter(f => f !== filePath);

    const fullPath = path.join(__dirname, filePath);
    if (fs.existsSync(fullPath)) fs.unlinkSync(fullPath);

    await pool.execute(
      'UPDATE applications SET doc_paths = ? WHERE id = ?',
      [JSON.stringify(updatedFiles), appId]
    );

    res.redirect('/edit/' + appId);
  } catch (err) {
    console.error(err);
    res.send('Error deleting file');
  }
});


// =========================
//  ROUTES
// =========================

// HOME
app.get('/', (req, res) => {
  res.render('index', { appName: 'Scholarship Portal' });
});

// ABOUT
app.get('/about', (req, res) => {
  res.render('about');
});

// APPLY FORM
app.get('/apply', (req, res) => {
  res.render('apply');
});

// APPLY SUBMIT
app.post('/apply', upload.array('photos', 6), async (req, res) => {
  try {
    const { name, rollno, email, course, category, scholarship_name } = req.body;

    if (!name || !rollno || !email || !scholarship_name) {
      return res.send('Required fields missing');
    }

    const [users] = await pool.execute(
      'SELECT id FROM users WHERE email = ?',
      [email]
    );

    let studentId;
    if (users.length) {
      studentId = users[0].id;
    } else {
      const [u] = await pool.execute(
        'INSERT INTO users (name, email, passwordHash, role) VALUES (?, ?, ?, ?)',
        [name, email, '', 'student']
      );
      studentId = u.insertId;
    }

    const paths = (req.files || []).map(f => '/uploads/' + f.filename);

    const [ins] = await pool.execute(
      `INSERT INTO applications
      (studentId, rollNo, course, category, scholarship_name, doc_paths, status)
      VALUES (?, ?, ?, ?, ?, ?, 'pending')`,
      [
        studentId,
        rollno,
        course || '',
        category || '',
        scholarship_name,
        JSON.stringify(paths)
      ]
    );

    res.send(`
      
      <marquee scrollamount = "20"> ⚠️PLEASE NOTE DOWN THE UNIQUE APPLICATION ID PROVIDED BELOW. THIS WILL BE NEEDED IN FURTHER APPLICATION PROCESS!!!⚠️  </marquee>  
      <h3>Application Submitted Successfully ✔ </h3>
      <p>Application ID: <strong>${ins.insertId}</strong></p>
      <h5>Your Scholarship Takes Around 47 Days to Get Approved</h5>
      <a href=/>Home Page</a>

    `);
  } catch (err) {
    console.error(err);
    res.send('Server error');
  }
});

// STATUS
app.get('/status', async (req, res) => {
  const id = req.query.id;
  if (!id) return res.send('No Application ID');

  const [rows] = await pool.execute(
    `SELECT a.*, u.name AS studentName, u.email AS studentEmail
     FROM applications a
     JOIN users u ON a.studentId = u.id
     WHERE a.id = ?`,
    [id]
  );

  if (!rows.length) return res.send('Invalid ID');

  let files = [];
  try { files = JSON.parse(rows[0].doc_paths || '[]'); } catch {}

  const [msgs] = await pool.execute(
    'SELECT * FROM messages WHERE applicationId = ?',
    [id]
  );

  res.render('status', { app: rows[0], files, messages: msgs });
});
// =========================
//  EDIT APPLICATION (STUDENT)
// =========================
app.get('/edit/:id', async (req, res) => {
  const id = req.params.id;

  const [rows] = await pool.execute(
    `SELECT a.*, u.name AS studentName, u.email AS studentEmail
     FROM applications a
     JOIN users u ON a.studentId = u.id
     WHERE a.id = ?`,
    [id]
  );

  if (!rows.length) {
    return res.send('Application not found');
  }

  // allow edit only if rejected
  if (rows[0].status !== 'rejected') {
    return res.send('You can edit only rejected applications');
  }

  let files = [];
  try {
    files = JSON.parse(rows[0].doc_paths || '[]');
  } catch {}

  res.render('edit', {
    app: rows[0],
    files
  });
});

// =========================
//  RESUBMIT APPLICATION
// =========================
app.post('/edit/:id', upload.array('photos', 6), async (req, res) => {
  const id = req.params.id;

  const files = req.files || [];
  const newPaths = files.map(f => '/uploads/' + f.filename);

  const [rows] = await pool.execute(
    'SELECT doc_paths FROM applications WHERE id = ?',
    [id]
  );

  let oldFiles = [];
  try {
    oldFiles = JSON.parse(rows[0].doc_paths || '[]');
  } catch {}

  const updatedFiles = oldFiles.concat(newPaths);

  await pool.execute(
    `UPDATE applications
     SET doc_paths = ?, status = 'pending'
     WHERE id = ?`,
    [JSON.stringify(updatedFiles), id]
  );

  res.redirect('/status?id=' + id);
});

// =========================
//  ADMIN
// =========================
app.get('/admin/login', (req, res) => {
  res.render('login', { error: null });
});

app.post('/admin/login', async (req, res) => {
  const { email, password } = req.body;

  const [rows] = await pool.execute(
    "SELECT * FROM users WHERE email = ? AND role = 'admin'",
    [email]
  );

  if (!rows.length || rows[0].passwordHash !== password) {
    return res.render('login', { error: 'Invalid credentials' });
  }

  req.session.admin = rows[0];
  res.redirect('/admin/dashboard');
});

function ensureAdmin(req, res, next) {
  if (req.session.admin) return next();
  res.redirect('/admin/login');
}

app.get('/admin/logout', (req, res) => {
  req.session.destroy(() => res.redirect('/admin/login'));
});

app.get('/admin/dashboard', ensureAdmin, async (req, res) => {
  const [apps] = await pool.execute(
    `SELECT a.*, u.name, u.email
     FROM applications a
     JOIN users u ON a.studentId = u.id
     ORDER BY a.createdAt DESC`
  );

  res.render('admin', { admin: req.session.admin, apps });
});

app.get('/admin/view/:id', ensureAdmin, async (req, res) => {
  const id = req.params.id;

  const [rows] = await pool.execute(
    `SELECT a.*, u.name AS studentName, u.email AS studentEmail
     FROM applications a
     JOIN users u ON a.studentId = u.id
     WHERE a.id = ?`,
    [id]
  );

  if (!rows.length) return res.send('Not found');

  let files = [];
  try { files = JSON.parse(rows[0].doc_paths || '[]'); } catch {}

  const [msgs] = await pool.execute(
    'SELECT * FROM messages WHERE applicationId = ?',
    [id]
  );

  res.render('admin-view', {
    admin: req.session.admin,
    app: rows[0],
    files,
    messages: msgs
  });
});

app.post('/admin/approve/:id', ensureAdmin, async (req, res) => {
  await pool.execute(
    'UPDATE applications SET status = "approved" WHERE id = ?',
    [req.params.id]
  );
  res.redirect('/admin/view/' + req.params.id);
});

app.post('/admin/reject/:id', ensureAdmin, async (req, res) => {
  const reason = req.body.reason || 'Rejected';
  await pool.execute(
    'UPDATE applications SET status = "rejected" WHERE id = ?',
    [req.params.id]
  );
  await pool.execute(
    'INSERT INTO messages (applicationId, fromRole, text) VALUES (?, "admin", ?)',
    [req.params.id, reason]
  );
  res.redirect('/admin/view/' + req.params.id);
});

// =========================
//  START SERVER
// =========================
app.get('/about', (req, res) => {
  res.render('about');
});

const PORT = 3000;
app.listen(PORT, () => {
  console.log('Server running at http://localhost:' + PORT);
});
