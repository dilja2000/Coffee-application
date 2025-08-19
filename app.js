const express = require("express");
const mysql = require("mysql2");
const bcrypt = require("bcrypt");
const path = require("path");
const multer=require('multer')
const app = express();

const saltRounds = 10;
const session = require('express-session');

// const router = express.Router();

const storage = multer.diskStorage({
  destination: './uploads/',
  filename: (req, file, cb) => {
    cb(null, Date.now() + path.extname(file.originalname));
  }
});


const upload = multer({ storage: storage });

app.use(session({
  secret: 'your_secret_key',
  resave: false,
  saveUninitialized: true
}));




app.use(express.urlencoded({ extended: true }));
app.use(express.json());
app.use(express.static("public"));
app.use('/uploads', express.static('uploads'));

app.set('views', path.join(__dirname, 'views'));

app.set('view engine','ejs')

const con = mysql.createConnection({
  host: "localhost",
  user: "root",
  password: "dilja@2001",
  database: "login",
});

con.connect((err) => {
  if (err) throw err;
  console.log("userdb connected");
});

app.get("/register", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "register.html"));
});
app.get("/login", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "login.html"));
});





app.get("/", (req, res) => {
  con.query("SELECT product_name,image FROM product", (err, products) => {
    if (err) {
      console.error(err);
      return res.status(500).json({ error: "Database query error" });
    }
    res.render("home", { products: products }); 
  });
});




app.post('/review', (req, res) => {
  if (!req.session.userId) {
      return res.status(401).json({ message: "Please log in to post a review" });
  }

  const userId = req.session.userId;

  // Fetch username and email from database
  con.query("SELECT username, email FROM users WHERE id = ?", [userId], (err, userResult) => {
      if (err || userResult.length === 0) {
          return res.status(500).json({ message: "Error fetching user details" });
      }

      const { username, email } = userResult[0];
      const { review } = req.body;

      // Insert review into database
      con.query(
          "INSERT INTO reviews (user_id, username, email, review) VALUES (?, ?, ?, ?)",
          [userId, username, email, review],
          (err, result) => {
              if (err) {
                  return res.status(500).json({ message: "Failed to post review" });
              }
              return res.status(201).json({ message: "Review posted successfully" });
          }
      );
  });
});



app.post("/register", upload.single("image"), async (req, res) => {
  const { username, email, password, role } = req.body;
  const image = req.file ? req.file.filename : null; // Store image filename

  try {
    // Regular Expression for Strong Password
    const strongPasswordRegex = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]{8,}$/;

    if (!password) {
      return res.status(400).send("Password required");
    }

    if (!strongPasswordRegex.test(password)) {
      return res.status(400).send("Password must be at least 8 characters long, include an uppercase letter, a lowercase letter, a number, and a special character.");
    }

    // Hash Password
    const salt = await bcrypt.genSalt(saltRounds);
    const hashedPassword = await bcrypt.hash(password, salt);

    // Insert Data into Database
    const my_query = "INSERT INTO users (username, email, password, role, image) VALUES (?, ?, ?, ?, ?)";
    const values = [username, email, hashedPassword, role, image];

    con.query(my_query, values, (err, result) => {
      if (err) {
        console.error(err);
        return res.status(500).send("Error registering user");
      }

      res.redirect("/login");
    });
  } catch (error) {
    console.error(error);
    res.status(500).send("Server error");
  }
});


app.post("/login", (req, res) => {
  const { email, password } = req.body;

  con.query("SELECT * FROM users WHERE email = ?", [email], async (err, result) => {
    if (err) {
      console.log(err);
      return res.status(500).send("Server error");
    }

    if (result.length === 0) {
      return res.status(400).send("User not found");ch
    }

    const user = result[0];
    const match = await bcrypt.compare(password, user.password);
  
    
    if (match) {
      req.session.userId = user.id;
      req.session.username = user.username;
      req.session.email = user.email;
      req.session.role = user.role;
      
    
      if (user.role === "farmer") {
        return res.redirect("/dashboard");
      } else if (user.role === "admin") {
        return res.redirect("/admin");
      } else {
        return res.redirect("/user");
      }
    }
    else {
      return res.status(400).send("Invalid credentials");
    }
  });
});


app.post("/add-product", upload.single("image"), (req, res) => {
  if (!req.session.userId) {
    return res.status(403).send("Unauthorized");
  }

  const { product_name, price, quantity } = req.body;
  const image = req.file ? req.file.filename : null; // Get uploaded image
  const farmer_id = req.session.userId; // Get the logged-in farmer's ID

  if (!product_name || !price || !quantity || !image) {
    return res.status(400).send("All fields are required");
  }

  // Check if the farmer is approved
  const checkUserQuery = "SELECT status FROM users WHERE id = ? AND role='farmer'";
  con.query(checkUserQuery, [farmer_id], (err, results) => {
    if (err) {
      console.error("Error checking user status:", err);
      return res.status(500).send("Error checking user status");
    }

    if (results.length === 0 || results[0].status !== "approved") {
      return res.status(403).send("Access denied. Farmer is not approved.");
    }

    // Insert product along with the farmer_id
    const query = "INSERT INTO product (product_name, price, quantity, image, farmer_id) VALUES (?, ?, ?, ?, ?)";
    const values = [product_name, price, quantity, image, farmer_id];

    con.query(query, values, (err) => {
      if (err) {
        console.error("Error adding product:", err);
        return res.status(500).send("Error adding product");
      }
      res.status(201).send("Product added successfully");
    });
  });
});



app.get('/get-product', (req, res) => {
  const query = `
      SELECT p.*, username AS farmer_name
      FROM product p
      JOIN users u ON p.farmer_id = u.id
  `;
  
  con.query(query, (err, result) => {
      if (err) {
          console.error("Error:", err);
          return res.status(500).send("Error fetching products");
      }
      res.status(200).json(result);  // Send the result as JSON
  });
});





app.get('/user', (req, res) => {
  if (!req.session.userId) {
    return res.redirect('/login');
  }

  const userId = req.session.userId;
  const query = "SELECT username, email, image FROM users WHERE id = ?";

  con.query(query, [userId], (err, userResult) => {
    if (err) {
      console.error('Error fetching user data:', err);
      return res.status(500).send('Internal Server Error');
    }

   
    const menuQuery = `
    SELECT product.product_name, product.price, product.quantity, product.image, users.username AS farmer_name
    FROM product
    JOIN users ON product.farmer_id = users.id
  `;
  
    con.query(menuQuery, (err, menuResults) => {
      if (err) {
        console.error('Database query error:', err);
        return res.status(500).send('Internal Server Error');
      }

      res.render('user', {
        username: userResult[0].username,
        email: userResult[0].email,
        image: userResult[0].image,
        menuItems: menuResults
      });
    });
  });
});





app.get('/user/:id', (req, res) => {
  const userId = req.params.id;
  const query = 'SELECT * FROM users WHERE id = ?';

  con.query(query, [userId], (err, result) => {
      if (err) {
          console.error(err);
          return res.status(500).send("Database error");
      }
      if (result.length === 0) {
          return res.status(404).send("User not found");
      }
      res.render('userDetails', { user: result[0] });
  });
});



app.get('/farmer/:id', (req, res) => {
  const farmerId = req.params.id;
  const query = 'SELECT * FROM users WHERE id = ?';

  con.query(query, [farmerId], (err, result) => {
      if (err) {
          console.error(err);
          return res.status(500).send("Database error");
      }
      if (result.length === 0) {
          return res.status(404).send("FARMER not found");
      }
      res.render('farmerDetails', { farmer: result[0] });
  });
});



app.put("/update-product/:id", upload.single("image"), (req, res) => {
  if (!req.session.userId) {
    return res.status(403).send("Unauthorized");
  }

  const { product_name, price, quantity } = req.body;
  const productId = req.params.id;
  let image = req.file ? req.file.filename : null;

  if (!product_name || !price || !quantity) {
    return res.status(400).json({ error: "All fields are required" });
  }

  // Check if the user is approved
  const checkUserQuery = "SELECT status FROM users WHERE id = ? and role='farmer'";
  con.query(checkUserQuery, [req.session.userId], (err, results) => {
    if (err) {
      console.error("Error checking user status:", err);
      return res.status(500).json({ error: "Error checking user status" });
    }

    if (results.length === 0 || results[0].status !== "approved") {
      return res.status(403).json({ error: "Access denied. Farmer is not approved." });
    }

    // Check if the product belongs to the logged-in farmer
    const checkProductOwnerQuery = "SELECT * FROM product WHERE id = ? AND farmer_id = ?";
    con.query(checkProductOwnerQuery, [productId, req.session.userId], (err, product) => {
      if (err) {
        console.error("Error checking product ownership:", err);
        return res.status(500).json({ error: "Error checking product ownership" });
      }

      if (product.length === 0) {
        return res.status(403).json({ error: "You are not authorized to update this product" });
      }

      // If no new image is uploaded, use the existing image
      if (!image) {
        image = product[0].image;  // Use the current image from the database
      }

      // Proceed to update the product if ownership matches
      const updateQuery = "UPDATE product SET product_name = ?, price = ?, quantity = ?, image = ? WHERE id = ?";
      const values = [product_name, price, quantity, image, productId];

      con.query(updateQuery, values, (err, result) => {
        if (err) {
          console.error("Error updating product:", err);
          return res.status(500).json({ error: "Error updating product" });
        }

        if (result.affectedRows === 0) {
          return res.status(404).json({ error: "Product not found" });
        }

        res.status(200).json({ message: "Product updated successfully" });
      });
    });
  });
});






app.delete("/delete-product/:id", (req, res) => {
  if (!req.session.userId) {
    return res.status(403).send("Unauthorized");
  }

  const productId = req.params.id;

  // Check if the user is approved
  const checkUserQuery = "SELECT status FROM users WHERE id = ? and role='farmer'";
  con.query(checkUserQuery, [req.session.userId], (err, results) => {
    if (err) {
      console.error("Error checking user status:", err);
      return res.status(500).send("Error checking user status");
    }

    if (results.length === 0 || results[0].status !== "approved") {
      return res.status(403).send("Access denied. Farmer is not approved.");
    }

    // Check if the product belongs to the logged-in farmer
    const checkProductOwnerQuery = "SELECT * FROM product WHERE id = ? AND farmer_id = ?";
    con.query(checkProductOwnerQuery, [productId, req.session.userId], (err, product) => {
      if (err) {
        console.error("Error checking product ownership:", err);
        return res.status(500).send("Error checking product ownership");
      }

      if (product.length === 0) {
        return res.status(403).send("You are not authorized to delete this product");
      }

      // Proceed to delete the product if ownership matches
      const deleteQuery = "DELETE FROM product WHERE id = ?";
      con.query(deleteQuery, [productId], (err, result) => {
        if (err) {
          console.error("Error deleting product:", err);
          return res.status(500).send("Error deleting product");
        }

        res.status(200).send("Product deleted successfully");
      });
    });
  });
});



app.post('/edituser', upload.single('image'), async (req, res) => {
  const { username, email, password } = req.body;
  const userId = req.session.userId;
  
  // If a new image is uploaded, get the new image filename
  let image = req.file ? req.file.filename : null;

  try {
    // Check if password is provided
    if (!password) {
      return res.status(400).send("Password required");
    }

    // Hash the new password
    const salt = await bcrypt.genSalt(saltRounds);
    const hashedPassword = await bcrypt.hash(password, salt);

    // Retrieve the current image from the database if no new image is uploaded
    if (!image) {
      const currentImageQuery = `SELECT image FROM users WHERE id = ?`;
      con.query(currentImageQuery, [userId], (err, result) => {
        if (err) {
          console.error("Error retrieving current image:", err);
          return res.status(500).send("Error updating profile.");
        }

        // If no image is currently in the database, set it to 'null'
        image = result.length > 0 && result[0].image ? result[0].image : null;

        // Now update the user data
        const updateQuery = `
          UPDATE users
          SET username = ?, email = ?, password = ?, image = ?
          WHERE id = ?
        `;
        
        con.query(updateQuery, [username, email, hashedPassword, image, userId], (err, result) => {
          if (err) {
            console.error("Error updating profile:", err);
            return res.status(500).send("Error updating profile.");
          }
          res.redirect("/user"); // Redirect to the user profile page
        });
      });
    } else {
      // If a new image is uploaded, update with the new image
      const updateQuery = `
        UPDATE users
        SET username = ?, email = ?, password = ?, image = ?
        WHERE id = ?
      `;
      con.query(updateQuery, [username, email, hashedPassword, image, userId], (err, result) => {
        if (err) {
          console.error("Error updating profile:", err);
          return res.status(500).send("Error updating profile.");
        }
        res.redirect("/user"); // Redirect to the user profile page
      });
    }

  } catch (error) {
    console.error("Error hashing password:", error);
    res.status(500).send("Error updating profile.");
  }
});


app.post("/editfarmer", upload.single('image'), async (req, res) => {
  const { username, email, password } = req.body;
  const userId = req.session.userId;
  let image = req.file ? req.file.filename : null; 

  try {
     
      const currentUserQuery = "SELECT image FROM users WHERE id = ?";
      con.query(currentUserQuery, [userId], async (err, result) => {
          if (err) {
              console.error("Error fetching current user data:", err);
              return res.status(500).send("Error fetching user data.");
          }

          let currentImage = result[0]?.image;

   
          if (!image) {
              image = currentImage;
          }

       
          let hashedPassword = null;
          if (password) {
              const salt = await bcrypt.genSalt(saltRounds);
              hashedPassword = await bcrypt.hash(password, salt);
          }

     
          const updateQuery = `
              UPDATE users
              SET username = ?, email = ?, password = ?, image = ?
              WHERE id = ?
          `;
          con.query(updateQuery, [username, email, hashedPassword || result[0].password, image, userId], (err, result) => {
              if (err) {
                  console.error("Error updating profile:", err);
                  return res.status(500).send("Error updating profile.");
              }
              res.redirect("/dashboard"); 
          });
      });
  } catch (error) {
      console.error("Error hashing password:", error);
      res.status(500).send("Error updating profile.");
  }
});

app.post('/editadmin', upload.single('image'), async (req, res) => {
  const { username, email, password } = req.body;
  const adminId = req.session.userId;
  
  // If a new image is uploaded, get the new image filename
  let image = req.file ? req.file.filename : null;

  try {
    if (!password) {
      return res.status(400).send("Password required");
    }

    const salt = await bcrypt.genSalt(saltRounds);
    const hashedPassword = await bcrypt.hash(password, salt);

    // Retrieve the current image from the database if no new image is uploaded
    if (!image) {
      const currentImageQuery = `SELECT image FROM users WHERE id = ?`;
      con.query(currentImageQuery, [adminId], (err, result) => {
        if (err) {
          console.error("Error retrieving current image:", err);
          return res.status(500).send("Error updating profile.");
        }

        // If no image is currently in the database, set it to 'null'
        image = result.length > 0 && result[0].image ? result[0].image : null;

        // Now update the user data
        const updateQuery = `
          UPDATE users
          SET username = ?, email = ?, password = ?, image = ?
          WHERE id = ?
        `;
        
        con.query(updateQuery, [username, email, hashedPassword, image, adminId], (err, result) => {
          if (err) {
            console.error("Error updating profile:", err);
            return res.status(500).send("Error updating profile.");
          }
          res.redirect("/admin");
        });
      });
    } else {
      // If new image is uploaded, update with the new image
      const updateQuery = `
        UPDATE users
        SET username = ?, email = ?, password = ?, image = ?
        WHERE id = ?
      `;
      con.query(updateQuery, [username, email, hashedPassword, image, adminId], (err, result) => {
        if (err) {
          console.error("Error updating profile:", err);
          return res.status(500).send("Error updating profile.");
        }
        res.redirect("/admin");
      });
    }

  } catch (error) {
    console.error("Error hashing password:", error);
    res.status(500).send("Error updating profile.");
  }
});





app.get("/dashboard", (req, res) => {
  if (!req.session.userId) {
      return res.redirect('/login');
  }

  const farmerId = req.session.userId;

  con.query("SELECT * FROM users WHERE id = ? AND role = 'farmer'", [farmerId], (err, result) => {
      if (err) return res.status(500).send("Server error");
      if (result.length === 0) return res.status(404).send("Farmer not found");

      con.query("SELECT * FROM orders", (err, orders) => {
          if (err) return res.status(500).send("Error fetching orders");

          con.query("SELECT username, email, review,created_at FROM reviews ORDER BY created_at DESC", (err, reviews) => {
              if (err) return res.status(500).send("Error fetching reviews");

              return res.render("dashboard", {
                  farmer: result[0],
                  orders: orders,
                  reviews: reviews
              });
          });
      });
  });
});






app.get('/admin', (req, res) => {
  const adminId = req.session.userId;
  const menuQuery = `
   SELECT product.product_name, product.price, product.quantity, product.image, users.username AS farmer_name
   FROM product
    JOIN users ON product.farmer_id = users.id
  `;

  con.query("SELECT * FROM users WHERE id = ? AND role = 'admin'", [adminId], (err, result) => {
      if (err) throw err;
      if (result.length === 0) {
          return res.status(404).send("Admin not found");
      }

 
      con.query('SELECT COUNT(*) AS totalUsers FROM users WHERE role = "user"', (err, userResult) => {
          if (err) throw err;

          con.query('SELECT COUNT(*) AS totalFarmers FROM users WHERE role = "farmer"', (err, farmerResult) => {
              if (err) throw err;

             
              con.query('SELECT * FROM users WHERE role = "user" ', (err, usersDetails) => {
                  if (err) throw err;


                  con.query('SELECT * FROM users WHERE role = "farmer" ', (err, farmersDetails) => {
                    if (err) throw err;

                    con.query(menuQuery, (err, menuResults) => {
                            if (err) {
                              console.error('Database query error:', err);
                              return res.status(500).send('Internal Server Error');
                            }

                            con.query("SELECT username, email, review,created_at FROM reviews ORDER BY created_at DESC", (err, reviews) => {
                              if (err) return res.status(500).send("Error fetching reviews");
                
                             
               
                  res.render("admin", {
                      admin: result[0],
                      totalUsers: userResult[0].totalUsers,
                      totalFarmers: farmerResult[0].totalFarmers,
                      usersDetails: usersDetails, 
                      farmersDetails: farmersDetails,
                      menuItems: menuResults,
                      reviews: reviews
                  })
                  })
                  });
                  });
              });
          });
      });
  });
});


app.post("/admin/approve/:id", (req, res) => {
  const farmerId = req.params.id;
  const sql = "UPDATE users SET status = 'approved' WHERE id = ? and role='farmer'";

  con.query(sql, [farmerId], (err, result) => {
    if (err) {
      return res.status(500).json({ message: "Error approving farmer", error: err });
    }
    res.json({ message: "Farmer approved successfully" });
  });
});

app.post("/admin/reject/:id", (req, res) => {
  const farmerId = req.params.id;
  const sql = "UPDATE users SET status = 'rejected' WHERE id = ? and role='farmer'";

  con.query(sql, [farmerId], (err, result) => {
    if (err) {
      return res.status(500).json({ message: "Error rejecting farmer", error: err });
    }
    res.json({ message: "Farmer rejected successfully" });
  });
});

app.post("/api/orders", (req, res) => {
  const { product_name, quantity, customer_name, address ,payment} = req.body;

  if (!product_name || !quantity || !customer_name || !address||!payment) {
    return res.status(400).json({ message: "All fields are required" });
  }

  const sql = "INSERT INTO orders (product_name, quantity, customer_name, address,payment_method) VALUES (?, ?, ?, ?, ?)";
  con.query(sql, [product_name, quantity, customer_name, address,payment], (err, result) => {
    if (err) {
      console.error("Error inserting order:", err);
      return res.status(500).json({ message: "Error placing order" });
    }
    res.status(201).json({ message: "Order placed successfully", orderId: result.insertId });
  });
});


app.post('/createadmin', upload.single("image"), (req, res) => {
 

  const { username, email, password, role } = req.body;
  const image = req.file ? req.file.filename : null;

  const query = 'INSERT INTO admins (username, email, password, role, image) VALUES (?, ?, ?, ?, ?)';
  const values = [username, email, password, role, image];

  con.query(query, values, (err, result) => {
      if (err) {
          console.error(err);
          return res.status(500).send("Error registering user");
      }
      res.send('Admin created successfully!');
  });
});


app.get('/adminlist',(req,res)=>{
  con.query('select username,email,image from admins',(err,result)=>{
    if (err) throw err;
    else{
      res.send(result)
    }
  })
})





app.listen(3000, () => {
  console.log("Server running on port 3000");
});



