/**
 * Centralized Role-Based Pricing Utility for Dharani Herbbals
 * Automatically applies accurate B2B pricing (Reseller, Retailer, Distributor)
 * across Dashboard, Catalog, Product Details, Cart, and Checkout.
 */

import { isArppuShampoo, isAloeVeraShampoo } from './formatters';

/**
 * Detect user role type cleanly
 */
export const getUserRoleInfo = (user) => {
  if (!user) {
    return {
      isReseller: false,
      isRetailer: false,
      isDistributor: false,
      isB2B: false,
      isCustomer: true,
      roleName: 'customer',
    };
  }

  const roleStr = String(
    user?.role ||
    user?.userType ||
    user?.user_type ||
    user?.customer_type ||
    user?.type ||
    user?.category ||
    user?.account_type ||
    ''
  ).toLowerCase().trim();

  const isReseller = roleStr.includes('reseller') || user?.is_reseller === true;
  const isRetailer = roleStr.includes('retailer') || user?.is_retailer === true;
  const isDistributor = roleStr.includes('distributor') || user?.is_distributor === true;
  const isB2B = isReseller || isRetailer || isDistributor || roleStr.includes('b2b') || user?.is_b2b === true;
  const isCustomer = !isB2B;

  return {
    isReseller,
    isRetailer,
    isDistributor,
    isB2B,
    isCustomer,
    roleName: isReseller ? 'reseller' : isRetailer ? 'retailer' : isDistributor ? 'distributor' : 'customer',
  };
};

/**
 * Get effective unit price for a product or variation given the active user
 */
export const getEffectivePrice = (item, user) => {
  if (!item) return 0;

  const { isReseller, isRetailer, isDistributor } = getUserRoleInfo(user);
  const isFixedCustomerShampoo = isArppuShampoo(item) || isAloeVeraShampoo(item);

  const rawMrp = parseFloat(String(item.mrp || item.originalPrice || item.price || 0).replace(/[^\d.]/g, '')) || 0;
  const customerPrice = isFixedCustomerShampoo
    ? 65
    : (parseFloat(String(item.customer_price || item.price || rawMrp).replace(/[^\d.]/g, '')) || 0);
  const resellerPrice = parseFloat(String(item.reseller_price || 0).replace(/[^\d.]/g, '')) || 0;
  const retailerPrice = parseFloat(String(item.retailer_price || 0).replace(/[^\d.]/g, '')) || 0;
  const distributorPrice = parseFloat(String(item.distributor_price || 0).replace(/[^\d.]/g, '')) || 0;

  if (isReseller) {
    if (resellerPrice > 0) return resellerPrice;
    if (retailerPrice > 0) return retailerPrice;
    return customerPrice > 0 ? customerPrice : rawMrp;
  }

  if (isRetailer) {
    if (retailerPrice > 0) return retailerPrice;
    if (resellerPrice > 0) return resellerPrice;
    return customerPrice > 0 ? customerPrice : rawMrp;
  }

  if (isDistributor) {
    if (distributorPrice > 0) return distributorPrice;
    if (resellerPrice > 0) return resellerPrice;
    if (retailerPrice > 0) return retailerPrice;
    return customerPrice > 0 ? customerPrice : rawMrp;
  }

  // Regular customer or guest (Arppu & Aloe Vera Shampoo fixed at ₹65 for customers)
  if (isFixedCustomerShampoo) {
    return 65;
  }
  return customerPrice > 0 ? customerPrice : (parseFloat(String(item.price || 0).replace(/[^\d.]/g, '')) || rawMrp);
};

/**
 * Returns full pricing details including MRP, discount, and role badges
 */
export const getPricingDetails = (item, user, language = 'ta') => {
  if (!item) {
    return {
      price: 0,
      mrp: 0,
      hasDiscount: false,
      discountPercent: 0,
      roleLabel: '',
      isRolePrice: false,
    };
  }

  const isTamil = language === 'ta';
  const roleInfo = getUserRoleInfo(user);
  const price = getEffectivePrice(item, user);

  let rawMrp = parseFloat(String(item.mrp || item.originalPrice || item.customer_price || item.price || price).replace(/[^\d.]/g, '')) || price;

  if (isArppuShampoo(item) || isAloeVeraShampoo(item)) {
    rawMrp = 65;
  }

  const hasDiscount = rawMrp > price;
  const discountPercent = hasDiscount && rawMrp > 0
    ? Math.round(((rawMrp - price) / rawMrp) * 100)
    : 0;

  let roleLabel = '';
  if (roleInfo.isReseller) {
    roleLabel = isTamil ? 'ரீசெல்லர் விலை' : 'Reseller Price';
  } else if (roleInfo.isRetailer) {
    roleLabel = isTamil ? 'ரீடெய்லர் விலை' : 'Retailer Price';
  } else if (roleInfo.isDistributor) {
    roleLabel = isTamil ? 'டிஸ்ட்ரிபியூட்டர் விலை' : 'Distributor Price';
  }

  return {
    price,
    mrp: rawMrp,
    hasDiscount,
    discountPercent,
    roleLabel,
    isRolePrice: Boolean(roleInfo.isB2B && roleLabel),
  };
};
