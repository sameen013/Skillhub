const express = require('express');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const sqlite3 = require('sqlite3').verbose();

const app = express();

// --- MIDDLEWARE ---
app.use(cors());
app.use(express.json());

// --- DATABASE SETUP (Using SQLite) ---
const db = new sqlite3.Database('./skillhub.db', sqlite3.OPEN_READWRITE | sqlite3.OPEN_CREATE, (err) => {
    if (err) {
        console.error("Error opening database " + err.message);
    } else {
        console.log("Database connected successfully.");
        // Create tables if they don't exist
        db.serialize(() => {
            db.run(`CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                fullName TEXT NOT NULL,
                email TEXT NOT NULL UNIQUE,
                password TEXT NOT NULL
            )`);
            db.run(`CREATE TABLE IF NOT EXISTS courses (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL,
                description TEXT
            )`);
            db.run(`CREATE TABLE IF NOT EXISTS enrollments (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                userId INTEGER,
                courseId INTEGER,
                progress INTEGER DEFAULT 0,
                status TEXT DEFAULT 'In Progress',
                UNIQUE(userId, courseId),
                FOREIGN KEY(userId) REFERENCES users(id),
                FOREIGN KEY(courseId) REFERENCES courses(id)
            )`);
            
            // Seed courses table if it's empty
            const courses = [
                { name: 'Graphic Design Learning Path', description: 'A comprehensive guide to becoming a graphic designer.' },
                { name: 'Basic Computer Course', description: 'Learn the fundamentals of computer operation, hardware, and software.' },
                { name: 'Art Design Fundamentals', description: 'Explore principles of art, including color theory and composition.' }
            ];
            db.get("SELECT count(*) as count FROM courses", (err, row) => {
                if (row && row.count === 0) {
                    const stmt = db.prepare("INSERT INTO courses (name, description) VALUES (?, ?)");
                    courses.forEach(course => {
                        stmt.run(course.name, course.description);
                    });
                    stmt.finalize();
                    console.log("Courses seeded to database.");
                }
            });
        });
    }
});

const JWT_SECRET = 'your-super-secret-key-that-should-be-in-a-env-file';

// --- AUTHENTICATION MIDDLEWARE ---
const authenticateToken = (req, res, next) => {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];
    if (token == null) return res.sendStatus(401); // Unauthorized
    jwt.verify(token, JWT_SECRET, (err, userPayload) => {
        if (err) return res.sendStatus(403); // Forbidden
        req.user = userPayload.user;
        next();
    });
};

// --- API ROUTES ---

// 1. User Registration
app.post('/api/auth/register', async (req, res) => {
    const { fullName, email, password } = req.body;
    if (!fullName || !email || !password) {
        return res.status(400).json({ message: 'Please provide all required fields.' });
    }

    db.get("SELECT * FROM users WHERE email = ?", [email], async (err, row) => {
        if (err) return res.status(500).json({ message: 'Database error.' });
        if (row) return res.status(400).json({ message: 'An account with this email already exists.' });
        
        const salt = await bcrypt.genSalt(10);
        const hashedPassword = await bcrypt.hash(password, salt);
        
        db.run("INSERT INTO users (fullName, email, password) VALUES (?, ?, ?)", [fullName, email, hashedPassword], function(err) {
            if (err) return res.status(500).json({ message: 'Server error during registration.' });
            res.status(201).json({ message: 'Registration successful!' });
        });
    });
});

// 2. User Login
app.post('/api/auth/login', (req, res) => {
    const { email, password } = req.body;
    db.get("SELECT * FROM users WHERE email = ?", [email], async (err, user) => {
        if (err) return res.status(500).json({ message: 'Server error.' });
        if (!user) return res.status(400).json({ message: 'Invalid email or password.' });

        const isMatch = await bcrypt.compare(password, user.password);
        if (!isMatch) return res.status(400).json({ message: 'Invalid email or password.' });

        const payload = { user: { id: user.id, email: user.email, fullName: user.fullName } };
        jwt.sign(payload, JWT_SECRET, { expiresIn: '1h' }, (err, token) => {
            if (err) throw err;
            res.json({ message: 'Login successful!', token, user: { id: user.id, fullName: user.fullName, email: user.email } });
        });
    });
});

// 3. Get all courses
app.get('/api/courses', (req, res) => {
    db.all("SELECT id, name, description FROM courses", [], (err, rows) => {
        if (err) return res.status(500).json({ message: 'Could not retrieve courses.' });
        res.json(rows);
    });
});

// 4. Enroll in a course
app.post('/api/enroll/:courseId', authenticateToken, (req, res) => {
    const courseId = parseInt(req.params.courseId, 10);
    const userId = req.user.id;

    db.get("SELECT * FROM enrollments WHERE userId = ? AND courseId = ?", [userId, courseId], (err, row) => {
        if (err) return res.status(500).json({ message: 'Database error.' });
        if (row) return res.status(400).json({ message: 'You are already enrolled in this course.' });

        db.run("INSERT INTO enrollments (userId, courseId) VALUES (?, ?)", [userId, courseId], function(err) {
            if (err) return res.status(500).json({ message: 'Could not enroll in course.' });
            res.status(201).json({ message: 'Successfully enrolled!' });
        });
    });
});

// 5. Get Dashboard Data
app.get('/api/dashboard', authenticateToken, (req, res) => {
    const userId = req.user.id;
    const sql = `
        SELECT c.id, c.name, e.status, e.progress
        FROM enrollments e
        JOIN courses c ON e.courseId = c.id
        WHERE e.userId = ?
    `;
    db.all(sql, [userId], (err, rows) => {
        if (err) return res.status(500).json({ message: 'Could not fetch dashboard data.' });
        
        const enrolledCourses = rows.map(r => ({
             id: r.id,
             name: r.name,
             progress: r.progress,
             status: r.progress >= 80 ? 'Completed' : 'In Progress'
        }));

        let totalProgress = 0;
        rows.forEach(e => { totalProgress += e.progress; });
        const overallProgress = rows.length > 0 ? totalProgress / rows.length : 0;
        const certificatesEarned = rows.filter(e => e.progress >= 80).length;

        res.json({ enrolledCourses, overallProgress, certificatesEarned });
    });
});

// 6. Get details for a single course (for course-details.html)
app.get('/api/course/:courseId/details', authenticateToken, (req, res) => {
    const { courseId } = req.params;
    const { id: userId } = req.user;

    const courseSql = "SELECT * FROM courses WHERE id = ?";
    const enrollmentSql = "SELECT * FROM enrollments WHERE userId = ? AND courseId = ?";

    db.get(courseSql, [courseId], (err, course) => {
        if (err || !course) return res.status(404).json({ message: "Course not found." });
        
        db.get(enrollmentSql, [userId, courseId], (err, enrollment) => {
            if (err) return res.status(500).json({ message: "Database error." });
            
            // **** THIS IS THE LINE I FIXED ****
            // It was "res.status(4D)" before. It is now correct.
            if (!enrollment) return res.status(403).json({ message: "You are not enrolled in this course." });
            
            // In a real application, you would also fetch the course steps/content here
            res.json({ course, enrollment });
        });
    });
});


// 7. Update course progress
app.post('/api/course/:courseId/progress', authenticateToken, (req, res) => {
    const { courseId } = req.params;
    const { id: userId } = req.user;
    const { progress } = req.body;

    if (progress === undefined || progress < 0 || progress > 100) {
        return res.status(400).json({ message: "Invalid progress value." });
    }

    const newStatus = progress >= 80 ? 'Completed' : 'In Progress';
    const sql = "UPDATE enrollments SET progress = ?, status = ? WHERE userId = ? AND courseId = ?";

    db.run(sql, [progress, newStatus, userId, courseId], function(err) {
        if (err) return res.status(500).json({ message: "Failed to update progress." });
        if (this.changes === 0) return res.status(404).json({ message: "Enrollment not found." });
        res.status(200).json({ message: "Progress updated successfully." });
    });
});


// --- START THE SERVER ---
const PORT = 3001; // <-- I HAVE CHANGED THIS FROM 3000 to 3001
app.listen(PORT, () => {
    console.log(`SkillHub NG backend is running on http://localhost:${PORT}`);
    console.log("If using an online compiler, connect to the public URL, not localhost.");
});


