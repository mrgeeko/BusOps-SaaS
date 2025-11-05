# BusOps Backend

Your Node.js + Express + PostgreSQL backend server!

## 📁 Project Structure

```
backend/
├── server.js        - Main server file (API routes)
├── db.js           - Database connection configuration
├── .env            - Environment variables (passwords, config)
├── .gitignore      - Files to ignore in Git
├── package.json    - Project dependencies and scripts
└── README.md       - This file!
```

## 🚀 How to Run

### Start the server:
```bash
npm run dev
```

This uses **nodemon** which auto-restarts when you change code!

### For production:
```bash
npm start
```

## 🌐 API Endpoints

Once running, visit these URLs in your browser:

- **Health Check:** http://localhost:5000/
- **Database Test:** http://localhost:5000/api/test-db
- **Hello World:** http://localhost:5000/api/hello

## 📝 What Each File Does

### server.js
- Creates the Express server
- Defines all API routes (endpoints)
- Handles errors
- Starts listening on port 5000

### db.js
- Connects to PostgreSQL database
- Creates a connection pool for efficiency
- Exports the pool for other files to use

### .env
- Stores sensitive information (passwords, config)
- NEVER commit this file to Git!
- Different .env files for development vs production

## 🔧 Environment Variables

Edit `.env` to change these:

- `DB_HOST` - Database location (localhost)
- `DB_PORT` - Database port (5432)
- `DB_USER` - Database username (postgres)
- `DB_PASSWORD` - Your database password
- `DB_NAME` - Database name (busops_db)
- `PORT` - Server port (5000)
- `NODE_ENV` - Environment (development/production)

## 📚 Next Steps

1. ✅ Start the server with `npm run dev`
2. ✅ Test all endpoints in browser
3. ⏭️ Create routes table and API
4. ⏭️ Create trips table and API
5. ⏭️ Build booking system
6. ⏭️ Build seat management

---

**Happy coding! 🚌**
