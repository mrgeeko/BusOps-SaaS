# BusOps API Testing Guide

## 🎯 Complete CRUD Endpoints for Routes

You now have **5 endpoints** for managing routes:

| Method | Endpoint | Purpose | Browser testable? |
|--------|----------|---------|-------------------|
| GET | /api/routes | List all routes | ✅ Yes |
| GET | /api/routes/:id | Get one route | ✅ Yes |
| POST | /api/routes | Create new route | ❌ No (need tool) |
| PUT | /api/routes/:id | Update route | ❌ No (need tool) |
| DELETE | /api/routes/:id | Delete route | ❌ No (need tool) |

---

## 🧪 Test 1: GET Single Route (Browser)

**What it does:** Gets details for one specific route

**URL to test:**
```
http://localhost:5000/api/routes/1
```

**Expected response:**
```json
{
  "success": true,
  "route": {
    "id": 1,
    "origin": "Dhaka",
    "destination": "Chittagong",
    "distance_km": 264,
    "duration_hours": "6.0",
    "base_price": "800.00",
    "stops": ["Comilla", "Feni"],
    "is_active": true,
    "created_at": "2025-10-14T...",
    "updated_at": "2025-10-14T..."
  }
}
```

**Try different IDs:**
- http://localhost:5000/api/routes/2 (Dhaka → Sylhet)
- http://localhost:5000/api/routes/999 (Should return 404 error)

---

## 🧪 Test 2: CREATE New Route (Thunder Client / Postman)

**What it does:** Adds a brand new route to the database

**Method:** POST
**URL:** `http://localhost:5000/api/routes`
**Headers:** `Content-Type: application/json`
**Body (JSON):**
```json
{
  "origin": "Dhaka",
  "destination": "Barishal",
  "distance_km": 200,
  "duration_hours": 4.5,
  "base_price": 700,
  "stops": ["Faridpur", "Madaripur"]
}
```

**Expected response:**
```json
{
  "success": true,
  "message": "Route created successfully",
  "route": {
    "id": 8,
    "origin": "Dhaka",
    "destination": "Barishal",
    "distance_km": 200,
    "duration_hours": "4.5",
    "base_price": "700.00",
    "stops": ["Faridpur", "Madaripur"],
    "is_active": true,
    "created_at": "2025-10-14T...",
    "updated_at": "2025-10-14T..."
  }
}
```

**Test validation errors:**

Try sending incomplete data (should get 400 error):
```json
{
  "origin": "Dhaka"
}
```

Try invalid values (should get 400 error):
```json
{
  "origin": "Dhaka",
  "destination": "Barishal",
  "distance_km": -50,
  "duration_hours": 4.5,
  "base_price": 700
}
```

---

## 🧪 Test 3: UPDATE Existing Route (Thunder Client / Postman)

**What it does:** Modifies an existing route (e.g., change price)

**Method:** PUT
**URL:** `http://localhost:5000/api/routes/1`
**Headers:** `Content-Type: application/json`
**Body (JSON):**
```json
{
  "base_price": 850
}
```

**Expected response:**
```json
{
  "success": true,
  "message": "Route updated successfully",
  "route": {
    "id": 1,
    "origin": "Dhaka",
    "destination": "Chittagong",
    "distance_km": 264,
    "duration_hours": "6.0",
    "base_price": "850.00",  ← CHANGED!
    "stops": ["Comilla", "Feni"],
    "is_active": true,
    "created_at": "...",
    "updated_at": "..."  ← TIMESTAMP UPDATED!
  }
}
```

**Note:** You can update multiple fields at once:
```json
{
  "base_price": 900,
  "duration_hours": 6.5,
  "stops": ["Comilla", "Feni", "Sitakunda"]
}
```

**Test error handling:**
- PUT to non-existent route: `http://localhost:5000/api/routes/999`
- Send empty body: `{}`
- Send invalid data: `{ "distance_km": -100 }`

---

## 🧪 Test 4: DELETE Route (Thunder Client / Postman)

**What it does:** Removes a route (with safety checks!)

**Method:** DELETE
**URL:** `http://localhost:5000/api/routes/8` (the Barishal route you created)

**Expected response (if no trips associated):**
```json
{
  "success": true,
  "message": "Route deleted successfully"
}
```

**Expected response (if route has trips - like route 1):**
```json
{
  "success": true,
  "message": "Route marked as inactive (has 3 associated trips)",
  "note": "Route not deleted to preserve trip history"
}
```

**Why the safety check?**
- If you delete a route that has trips, you'd lose booking history!
- Instead, we "soft delete" by marking `is_active = false`
- The route won't show in normal queries, but data is preserved

**Test error handling:**
- DELETE non-existent route: `http://localhost:5000/api/routes/999`

---

## 🛠️ How to Test POST/PUT/DELETE

### Option 1: Thunder Client (In VS Code)

1. Open VS Code
2. Click Thunder Client icon (⚡) in left sidebar
3. Click "New Request"
4. Select method (POST, PUT, DELETE)
5. Enter URL
6. Click "Body" tab
7. Select "JSON"
8. Paste the JSON data
9. Click "Send"

### Option 2: Postman (Separate App)

1. Download Postman from https://www.postman.com/
2. Create new request
3. Select method
4. Enter URL
5. Go to "Body" → "raw" → "JSON"
6. Paste JSON data
7. Click "Send"

### Option 3: Command Line (curl)

**Create route:**
```bash
curl -X POST http://localhost:5000/api/routes \
  -H "Content-Type: application/json" \
  -d '{
    "origin": "Dhaka",
    "destination": "Barishal",
    "distance_km": 200,
    "duration_hours": 4.5,
    "base_price": 700,
    "stops": ["Faridpur", "Madaripur"]
  }'
```

**Update route:**
```bash
curl -X PUT http://localhost:5000/api/routes/1 \
  -H "Content-Type: application/json" \
  -d '{"base_price": 850}'
```

**Delete route:**
```bash
curl -X DELETE http://localhost:5000/api/routes/8
```

---

## 📝 Complete Test Checklist

### READ Operations (GET)
- [ ] Get all routes: http://localhost:5000/api/routes
- [ ] Get route ID 1: http://localhost:5000/api/routes/1
- [ ] Get route ID 2: http://localhost:5000/api/routes/2
- [ ] Get non-existent route: http://localhost:5000/api/routes/999 (should 404)

### CREATE Operation (POST)
- [ ] Create valid route (Dhaka → Barishal)
- [ ] Try creating route without required fields (should fail)
- [ ] Try creating route with negative distance (should fail)
- [ ] Try creating route with negative price (should fail)

### UPDATE Operation (PUT)
- [ ] Update route price
- [ ] Update multiple fields at once
- [ ] Update non-existent route (should 404)
- [ ] Send empty update body (should fail)
- [ ] Send invalid values (should fail)

### DELETE Operation (DELETE)
- [ ] Delete route without trips (should succeed)
- [ ] Delete route with trips (should soft-delete)
- [ ] Delete non-existent route (should 404)

---

## 🎓 Understanding HTTP Status Codes

Your API returns different codes based on what happens:

| Code | Meaning | When used |
|------|---------|-----------|
| 200 | OK | Successful GET, PUT, DELETE |
| 201 | Created | Successful POST (new resource) |
| 400 | Bad Request | Invalid input data |
| 404 | Not Found | Resource doesn't exist |
| 500 | Server Error | Database or code error |

---

## 🔍 What to Look For

### Good Signs ✅
- Server returns `"success": true`
- Data appears in pgAdmin after CREATE
- Changes reflected in database after UPDATE
- Route disappears/marked inactive after DELETE
- Error messages are helpful

### Red Flags ❌
- Server crashes (check terminal)
- `"success": false` with confusing error
- Changes not saving to database
- Can create duplicate routes
- Can delete route without safety checks

---

## 💡 Pro Tips

1. **Always check pgAdmin** after CREATE/UPDATE/DELETE to verify database changes
2. **Read error messages** - they tell you exactly what's wrong
3. **Test edge cases** - What happens with negative numbers? Empty strings? Huge numbers?
4. **Use meaningful data** - Test with real Bangladesh cities, realistic prices
5. **Keep a log** - Write down what you tested and results

---

## 🚀 Next Level Testing

Once basic CRUD works, try:
- Creating 10 routes and list them all
- Updating the same route multiple times (check `updated_at` changes)
- Deleting all routes you created
- Creating routes with empty `stops` array
- Creating routes with 10+ stops

---

## 🎯 Success Criteria

You've mastered CRUD when you can:
- [ ] Explain what each HTTP method does
- [ ] Create a new route via API
- [ ] Update any field of an existing route
- [ ] Delete a route safely
- [ ] Read and understand error messages
- [ ] Apply this pattern to trips and bookings

**This is the foundation of ALL backend development!** 🏆
