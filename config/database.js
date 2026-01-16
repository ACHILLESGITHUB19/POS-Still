import mongoose from "mongoose";
import dotenv from "dotenv";

dotenv.config();

const MONGO_URI = process.env.MONGODB_URI;

export const connectDB = async () => {
  try {
    if (!MONGO_URI) {
      throw new Error("MONGODB_URI is not defined in environment variables");
    }
    
    await mongoose.connect(MONGO_URI, {
      serverSelectionTimeoutMS: 10000, 
      socketTimeoutMS: 45000,
    }); 
    
    console.log(" MongoDB Atlas connected successfully");
  } catch (error) {
    console.error("MongoDB Atlas connection failed:", error.message);
    process.exit(1); 
  }
};

// User Schema
const userSchema = new mongoose.Schema({
  username: { type: String, required: true, unique: true },
  password: { type: String, required: true },
  role: { type: String, enum: ["admin", "staff", "Cashier"], default: "staff" },
  status: { type: String, enum: ["active", "inactive"], default: "active" },
  lastLogin: { type: Date },
  createdAt: { type: Date, default: Date.now },
});

export const User = mongoose.model("User", userSchema);

// Category Schema
const categorySchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "Category name is required"],
      unique: true,
      trim: true,
    },
  },
  { timestamps: true }
);

export const Category = mongoose.model("Category", categorySchema);

// Product Schema
const productSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "Product name is required"],
      trim: true,
    },
    category: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Category",
      required: false,
    },
    price: {
      type: Number,
      required: [true, "Product price is required"],
      min: 0,
    },
    stock: {
      type: Number,
      default: 0,
      min: 0,
    },
  },
  { timestamps: true }
);

export const Product = mongoose.model("Product", productSchema);

// Order Schema
const orderSchema = new mongoose.Schema({
  items: [
    {
      name: String,
      price: Number,
      quantity: Number,
      size: String,
      image: String,
    }
  ],
  subtotal: {
    type: Number,
    required: true,
    min: 0
  },
  tax: {
    type: Number,
    default: 0,
    min: 0
  },
  total: {
    type: Number,
    required: true,
    min: 0
  },
  payment: {
    method: {
      type: String,
      enum: ["cash", "gcash"],
      default: "cash",
      required: true
    },
    amountPaid: {
      type: Number,
      required: true,
      min: 0
    },
    change: {
      type: Number,
      default: 0,
      min: 0
    },
    status: {
      type: String,
      enum: ["pending", "completed", "failed", "refunded"],
      default: "completed"
    }
  },
  type: {
    type: String,
    enum: ["Dine In", "Take Out"],
    default: "Dine In"
  },
  status: {
    type: String,
    enum: ["pending", "preparing", "ready", "served", "completed", "cancelled"],
    default: "pending"
  },
  orderNumber: {
    type: String,
    unique: true,
    default: function() {
      const date = new Date();
      const year = date.getFullYear();
      const month = String(date.getMonth() + 1).padStart(2, '0');
      const day = String(date.getDate()).padStart(2, '0');
      const random = Math.floor(Math.random() * 1000).toString().padStart(3, '0');
      return `ORD-${year}${month}${day}-${random}`;
    }
  },
  notes: {
    type: String,
    default: ''
  },
  createdAt: {
    type: Date,
    default: Date.now,
  }
}, {
  timestamps: true
});

orderSchema.index({ createdAt: -1 });
orderSchema.index({ status: 1 });
orderSchema.index({ "payment.status": 1 });

export const Order = mongoose.models.Order || mongoose.model("Order", orderSchema);

// Stats Schema
const StatsSchema = new mongoose.Schema({
  date: {
    type: Date,
    required: true,
    unique: true,
    default: () => {
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      return today;
    }
  },
  
  totalOrders: {
    type: Number,
    default: 0
  },
  ordersToday: {
    type: Number,
    default: 0
  },
  
  itemsSold: {
    type: Number,
    default: 0
  },
  itemsSoldToday: {
    type: Number,
    default: 0
  },
  
  dineInOrders: {
    type: Number,
    default: 0
  },
  takeoutOrders: {
    type: Number,
    default: 0
  },
  
  paymentStats: {
    cash: { type: Number, default: 0 },
    gcash: { type: Number, default: 0 }
  },
  
  categoryStats: {
    Rice: { type: Number, default: 0 },
    Sizzling: { type: Number, default: 0 },
    Party: { type: Number, default: 0 },
    Drink: { type: Number, default: 0 },
    Cafe: { type: Number, default: 0 },
    Milk: { type: Number, default: 0 },
    Frappe: { type: Number, default: 0 }
  },
  
  topProducts: [{
    name: String,
    quantity: Number,
  }],
  
  lastUpdated: {
    type: Date,
    default: Date.now
  }
}, {
  timestamps: true
});

StatsSchema.statics.updateStats = async function(orderData) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  
  let stats = await this.findOne({ date: today });
  
  if (!stats) {
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);
    const yesterdayStats = await this.findOne({ date: yesterday });
    
    stats = new this({
      date: today,
      totalOrders: yesterdayStats ? yesterdayStats.totalOrders : 0,
      itemsSold: yesterdayStats ? yesterdayStats.itemsSold : 0,
      dineInOrders: yesterdayStats ? yesterdayStats.dineInOrders : 0,
      takeoutOrders: yesterdayStats ? yesterdayStats.takeoutOrders : 0,
      paymentStats: yesterdayStats ? yesterdayStats.paymentStats : {
        cash: 0, gcash: 0
      },
      categoryStats: yesterdayStats ? yesterdayStats.categoryStats : {
        Rice: 0, Sizzling: 0, Party: 0, Drink: 0, 
        Cafe: 0, Milk: 0, Frappe: 0
      }
    });
  }
  
  stats.totalOrders += 1;
  stats.ordersToday += 1;
  
  const itemsInOrder = orderData.items.reduce((sum, item) => sum + item.quantity, 0);
  stats.itemsSold += itemsInOrder;
  stats.itemsSoldToday += itemsInOrder;
  
  if (orderData.type === 'Dine In') {
    stats.dineInOrders += 1;
  } else if (orderData.type === 'Take Out') {
    stats.takeoutOrders += 1;
  }
  
  const paymentMethod = orderData.payment?.method || 'cash';
  if (stats.paymentStats[paymentMethod] !== undefined) {
    stats.paymentStats[paymentMethod] += 1;
  }
  
  orderData.items.forEach(item => {
    const itemName = item.name.toLowerCase();
    if (itemName.includes('bulgogi') || itemName.includes('lechon') || 
        itemName.includes('chicken') || itemName.includes('adobo') || 
        itemName.includes('shanghai') || itemName.includes('fish') || 
        itemName.includes('dory') || itemName.includes('pork')) {
      stats.categoryStats.Rice += item.quantity;
    } else if (itemName.includes('sizzling') || itemName.includes('sisig') || 
               itemName.includes('liempo') || itemName.includes('porkchop')) {
      stats.categoryStats.Sizzling += item.quantity;
    } else if (itemName.includes('pancit') || itemName.includes('spaghetti') || 
               itemName.includes('party')) {
      stats.categoryStats.Party += item.quantity;
    } else if (itemName.includes('lemonade') || itemName.includes('soda') || 
               itemName.includes('red tea') && !itemName.includes('milk')) {
      stats.categoryStats.Drink += item.quantity;
    } else if (itemName.includes('cafe') || itemName.includes('americano') || 
               itemName.includes('latte') || itemName.includes('macchiato') || 
               itemName.includes('coffee')) {
      stats.categoryStats.Cafe += item.quantity;
    } else if (itemName.includes('milk tea') || itemName.includes('matcha green tea')) {
      stats.categoryStats.Milk += item.quantity;
    } else if (itemName.includes('frappe') || itemName.includes('cookies & cream')) {
      stats.categoryStats.Frappe += item.quantity;
    }
  });
  
  orderData.items.forEach(item => {
    const existingProduct = stats.topProducts.find(p => p.name === item.name);
    if (existingProduct) {
      existingProduct.quantity += item.quantity;
    } else {
      stats.topProducts.push({
        name: item.name,
        quantity: item.quantity,
      });
    }
  });
  
  stats.topProducts.sort((a, b) => b.quantity - a.quantity);
  stats.topProducts = stats.topProducts.slice(0, 10);
  
  stats.lastUpdated = new Date();
  await stats.save();
  
  return stats;
};

StatsSchema.statics.getDashboardStats = async function() {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  
  const stats = await this.findOne({ date: today });
  
  if (!stats) {
    return {
      totalOrders: 0,
      totalProducts: 0,
      totalStocks: 0,
      ordersToday: 0,
      itemsSoldToday: 0,
      dineInToday: 0,
      takeoutToday: 0,
      paymentStats: {
        cash: 0, gcash: 0
      },
      categoryStats: {
        Rice: 0, Sizzling: 0, Party: 0, Drink: 0, 
        Cafe: 0, Milk: 0, Frappe: 0
      },
      topProducts: []
    };
  }
  
  const uniqueProducts = stats.topProducts.length;
  
  return {
    totalOrders: stats.totalOrders,
    totalProducts: uniqueProducts,
    totalStocks: stats.itemsSold,
    ordersToday: stats.ordersToday,
    itemsSoldToday: stats.itemsSoldToday,
    dineInToday: stats.dineInOrders,
    takeoutToday: stats.takeoutOrders,
    paymentStats: stats.paymentStats,
    categoryStats: stats.categoryStats,
    topProducts: stats.topProducts
  };
};

export const Stats = mongoose.models.Stats || mongoose.model("Stats", StatsSchema);

// Add MenuItem Schema
const menuItemSchema = new mongoose.Schema({
    name: {
        type: String,
        required: true,
        trim: true
    },
    price: {
        type: Number,
        required: true,
        min: 0
    },
    category: {
        type: String,
        required: true,
        enum: [
            'Rice Meals',
            'Sizzling',
            'Drinks',
            'Party Tray',
            'Coffee',
            'Milk Tea',
            'Snacks & Appetizer',
            'Budget Meal',
            'Desserts',
            'Specialities',
            'Frape'
        ]
    },
    status: {
        type: String,
        enum: ['available', 'unavailable'],
        default: 'available'
    },
    createdAt: {
        type: Date,
        default: Date.now
    },
    updatedAt: {
        type: Date,
        default: Date.now
    }
});

// Update timestamp
menuItemSchema.pre('save', function(next) {
    this.updatedAt = Date.now();
    next();
});

export const MenuItem = mongoose.model('MenuItem', menuItemSchema);