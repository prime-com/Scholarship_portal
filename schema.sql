-- schema.sql: create DB, tables, and seed admin (for demo)
CREATE DATABASE IF NOT EXISTS scholarship_db;
USE scholarship_db;

-- users table
CREATE TABLE IF NOT EXISTS users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  email VARCHAR(100) UNIQUE NOT NULL,
  passwordHash VARCHAR(255) NOT NULL,
  role VARCHAR(20) NOT NULL,
  createdAt DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- applications table
CREATE TABLE IF NOT EXISTS applications (
  id INT AUTO_INCREMENT PRIMARY KEY,
  studentId INT NOT NULL,
  rollNo VARCHAR(50) NOT NULL,
  course VARCHAR(100),
  category VARCHAR(50),
  scholarship_name VARCHAR(150),
  doc_paths TEXT,
  status VARCHAR(20) DEFAULT 'pending',
  createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
  updatedAt DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (studentId) REFERENCES users(id)
);

-- messages table
CREATE TABLE IF NOT EXISTS messages (
  id INT AUTO_INCREMENT PRIMARY KEY,
  applicationId INT NOT NULL,
  fromRole VARCHAR(20) NOT NULL,
  text TEXT NOT NULL,
  createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (applicationId) REFERENCES applications(id)
);

-- seed demo admin (change password before real use)
INSERT INTO users (name, email, passwordHash, role)
VALUES ('Admin', 'admin@college.com', 'admin123', 'admin')
ON DUPLICATE KEY UPDATE name = VALUES(name);




