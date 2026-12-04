/**
 * Cart Context for Dharani Herbbals
 * Exact business logic matching dharaniherbbals.in
 */

import React, { createContext, useContext, useState, useEffect, useMemo, useRef } from 'react';
import { View, Text, Animated, StyleSheet, Alert } from 'react-native';
import storage from '../services/storage';
import api from '../services/api';
import { useAuth } from './AuthContext';
import { SHIPPING_RULES } from '../constants/config';
import { getEffectivePrice } from '../utils/pricing';

const CartContext = createContext();

export const CartProvider = ({ children }) => {
  const { user, isCreditAccount, isDistributorOrReseller, isReseller, isRetailer, isDistributor } = useAuth();
  const [cartItems, setCartItems] = useState([]);
  const [selectedState, setSelectedState] = useState('Tamil Nadu');
  const [selectedAddressId, setSelectedAddressId] = useState(null);
  const [shippingRates, setShippingRates] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [toastInfo, setToastInfo] = useState(null);
  const toastAnim = useRef(new Animated.Value(-80)).current;
  const toastOpacity = useRef(new Animated.Value(0)).current;
  const toastTimer = useRef(null);

  // Load Dynamic Shipping Rates (Cache first, then API)
  const loadShippingRates = async () => {
    try {
      const cached = await storage.getCachedShippingRates();
      if (Array.isArray(cached) && cached.length > 0) {
        setShippingRates(cached);
      }
      const fresh = await api.getShippingCharges();
      if (Array.isArray(fresh) && fresh.length > 0) {
        setShippingRates(fresh);
      }
    } catch (e) {
      console.log('loadShippingRates error:', e.message);
    }
  };

  const triggerCartNotification = (productName = '') => {
    if (toastTimer.current) clearTimeout(toastTimer.current);
    setToastInfo({ productName });
    Animated.parallel([
      Animated.spring(toastAnim, {
        toValue: 0,
        friction: 6,
        tension: 80,
        useNativeDriver: true,
      }),
      Animated.timing(toastOpacity, {
        toValue: 1,
        duration: 250,
        useNativeDriver: true,
      }),
    ]).start();

    toastTimer.current = setTimeout(() => {
      Animated.parallel([
        Animated.timing(toastAnim, {
          toValue: -80,
          duration: 300,
          useNativeDriver: true,
        }),
        Animated.timing(toastOpacity, {
          toValue: 0,
          duration: 300,
          useNativeDriver: true,
        }),
      ]).start(() => {
        setToastInfo(null);
      });
    }, 2800);
  };

  // Initialize cart from storage & load dynamic shipping rates
  useEffect(() => {
    loadLocalCart();
    loadShippingRates();
  }, []);

  // When user signs in, sync remote cart
  useEffect(() => {
    if (user && !user.isGuest && user.id) {
      syncRemoteCart();
    }
  }, [user?.id, user?.isGuest]);

  const loadLocalCart = async () => {
    try {
      const items = await storage.getCart();
      if (Array.isArray(items)) {
        const repriced = user
          ? items.map(item => {
              const expectedPrice = getEffectivePrice(item, user);
              return expectedPrice > 0 ? { ...item, price: expectedPrice } : item;
            })
          : items;
        setCartItems(repriced);
      }
    } catch (e) {
      console.error('Error loading local cart:', e);
    }
  };

  const syncRemoteCart = async () => {
    if (!user || user.isGuest || !user.id) return;
    setIsLoading(true);
    try {
      const res = await api.getCart(user.id, {
        addressId: selectedAddressId,
        state: selectedState,
      });

      let items = [];
      if (Array.isArray(res)) {
        items = res;
      } else if (res && Array.isArray(res.cart)) {
        items = res.cart;
      } else if (res && Array.isArray(res.data)) {
        items = res.data;
      }

      if (items.length > 0) {
        let cachedProducts = (await storage.getCachedProducts()) || [];
        if (cachedProducts.length === 0) {
          cachedProducts = (await api.getProducts().catch(() => [])) || [];
        }
        const formatted = items.map(item => {
          const prodId = item.product_id || item.id;
          const matchedProd = cachedProducts.find(p => String(p.id) === String(prodId));
          const prodImage =
            item.product_image ||
            item.image ||
            item.image_url ||
            item.thumbnail ||
            item.product?.image ||
            item.product?.product_image ||
            item.product?.image_url ||
            item.product?.thumbnail ||
            matchedProd?.image ||
            matchedProd?.image_url ||
            matchedProd?.thumbnail ||
            matchedProd?.product_image ||
            '';
          const basePrice = parseFloat(item.price) || (matchedProd ? parseFloat(matchedProd.price) : 0);
          const enrichedItem = {
            id: prodId,
            cartItemId: item.id || item.cartItemId,
            name: item.product_name || item.name || matchedProd?.name || '',
            tamil_name: item.tamil_name || matchedProd?.tamil_name || '',
            image: prodImage,
            price: basePrice,
            quantity: item.quantity || 1,
            variation_id: item.variation_id || null,
            variation_name: item.variation_name || '',
            reseller_price: item.reseller_price ?? matchedProd?.reseller_price ?? 0,
            retailer_price: item.retailer_price ?? matchedProd?.retailer_price ?? 0,
            distributor_price: item.distributor_price ?? matchedProd?.distributor_price ?? 0,
            customer_price: item.customer_price ?? matchedProd?.customer_price ?? basePrice,
            gst_percentage: parseFloat(item.gst_percentage) || 5,
          };
          const rolePrice = getEffectivePrice(enrichedItem, user);
          if (rolePrice > 0) {
            enrichedItem.price = rolePrice;
          }
          return enrichedItem;
        });
        setCartItems(formatted);
        await storage.setCart(formatted);
      }
    } catch (e) {
      console.log('Sync remote cart non-blocking fail:', e.message);
    } finally {
      setIsLoading(false);
    }
  };

  // When user session changes (e.g. logs in as reseller or retailer), dynamically update cart items to their role price
  useEffect(() => {
    if (cartItems.length > 0 && user) {
      setCartItems(prev => {
        let changed = false;
        const updated = prev.map(item => {
          const expectedPrice = getEffectivePrice(item, user);
          if (expectedPrice > 0 && Math.abs(expectedPrice - item.price) > 0.01) {
            changed = true;
            return { ...item, price: expectedPrice };
          }
          return item;
        });
        if (changed) {
          storage.setCart(updated);
          return updated;
        }
        return prev;
      });
    }
  }, [user]);

  // Add product to cart with automatic role pricing
  const addToCart = async (product, quantity = 1, variation = null) => {
    const itemForPricing = variation
      ? {
          ...product,
          ...variation,
          reseller_price: parseFloat(variation.reseller_price) > 0 ? variation.reseller_price : product.reseller_price,
          retailer_price: parseFloat(variation.retailer_price) > 0 ? variation.retailer_price : product.retailer_price,
          distributor_price: parseFloat(variation.distributor_price) > 0 ? variation.distributor_price : product.distributor_price,
          customer_price: parseFloat(variation.customer_price) > 0 ? variation.customer_price : (variation.price ?? product.customer_price),
        }
      : product;
    const rolePrice = getEffectivePrice(itemForPricing, user);
    const numericPrice = rolePrice > 0 ? rolePrice : (
      typeof product.price === 'string'
        ? parseFloat(product.price.replace(/[^\d.]/g, ''))
        : parseFloat(product.price) || 0
    );

    const numericMrp = typeof product.mrp === 'string'
      ? parseFloat(product.mrp.replace(/[^\d.]/g, ''))
      : typeof product.originalPrice === 'string'
      ? parseFloat(product.originalPrice.replace(/[^\d.]/g, ''))
      : parseFloat(product.mrp || product.originalPrice) || numericPrice;

    const variationId = variation ? (variation.id || variation.variation_id) : null;
    const variationName = variation ? (variation.name || variation.size || variation.weight) : '';
    const resolvedImage =
      product.image ||
      product.image_url ||
      product.product_image ||
      product.thumbnail ||
      product.thumb ||
      product.image_thumb ||
      (Array.isArray(product.images) && product.images[0]) ||
      '';

    setCartItems(prev => {
      const existingIdx = prev.findIndex(
        i => String(i.id) === String(product.id) &&
             (variationId ? String(i.variation_id) === String(variationId) : !i.variation_id)
      );

      let updated;
      if (existingIdx > -1) {
        updated = prev.map((item, idx) =>
          idx === existingIdx
            ? {
                ...item,
                quantity: item.quantity + quantity,
                price: numericPrice,
                reseller_price: itemForPricing.reseller_price ?? item.reseller_price ?? 0,
                retailer_price: itemForPricing.retailer_price ?? item.retailer_price ?? 0,
                distributor_price: itemForPricing.distributor_price ?? item.distributor_price ?? 0,
                customer_price: itemForPricing.customer_price ?? item.customer_price ?? numericPrice,
              }
            : item
        );
      } else {
        const newItem = {
          id: product.id,
          name: product.name,
          tamil_name: product.tamil_name || product.name,
          image: resolvedImage,
          price: numericPrice,
          originalPrice: numericMrp,
          quantity: quantity,
          variation_id: variationId,
          variation_name: variationName,
          reseller_price: itemForPricing.reseller_price ?? 0,
          retailer_price: itemForPricing.retailer_price ?? 0,
          distributor_price: itemForPricing.distributor_price ?? 0,
          customer_price: itemForPricing.customer_price ?? numericPrice,
          gst_percentage: parseFloat(product.gst_percentage) || 5,
        };
        updated = [...prev, newItem];
      }

      storage.setCart(updated);
      return updated;
    });

    // Trigger visual notification
    triggerCartNotification(product?.tamil_name || product?.name || '');

    // Remote sync if logged in
    if (user && !user.isGuest && user.id) {
      try {
        await api.addToCart({
          userId: user.id,
          productId: product.id,
          quantity: quantity,
          variationId: variationId,
        });
      } catch (e) {
        console.warn('Backend addToCart non-blocking error:', e.message);
      }
    }
  };

  // Update item quantity
  const updateQuantity = async (productId, delta, variationId = null) => {
    let targetCartItemId = null;
    let newQty = 1;

    setCartItems(prev => {
      const updated = prev
        .map(item => {
          const isMatch = item.id === productId && (!variationId || item.variation_id === variationId);
          if (isMatch) {
            newQty = Math.max(1, item.quantity + delta);
            targetCartItemId = item.cartItemId;
            return { ...item, quantity: newQty };
          }
          return item;
        })
        .filter(item => item.quantity > 0);

      storage.setCart(updated);
      return updated;
    });

    // Remote sync
    if (user && !user.isGuest && targetCartItemId) {
      try {
        await api.updateCartItem(targetCartItemId, newQty);
      } catch (e) {
        console.warn('Backend update quantity error:', e.message);
      }
    }
  };

  // Remove item
  const removeFromCart = async (productId, variationId = null) => {
    let targetCartItemId = null;

    setCartItems(prev => {
      const itemToRemove = prev.find(
        i => i.id === productId && (!variationId || i.variation_id === variationId)
      );
      if (itemToRemove) targetCartItemId = itemToRemove.cartItemId;

      const updated = prev.filter(
        i => !(i.id === productId && (!variationId || i.variation_id === variationId))
      );
      storage.setCart(updated);
      return updated;
    });

    if (user && !user.isGuest && targetCartItemId) {
      try {
        await api.deleteCartItem(targetCartItemId);
      } catch (e) {
        console.warn('Backend remove from cart error:', e.message);
      }
    }
  };

  const clearCart = async () => {
    setCartItems([]);
    await storage.setCart([]);
  };

  // Check if user is B2B / Reseller / Retailer / Distributor / Staff / Credit Account
  const roleStr = String(
    user?.role || user?.userType || user?.user_type || user?.customer_type || user?.category || user?.account_type || ''
  ).toLowerCase();
  const isB2BUser = Boolean(
    isCreditAccount ||
    isDistributorOrReseller ||
    isReseller ||
    isRetailer ||
    isDistributor ||
    (user && (
      roleStr.includes('reseller') ||
      roleStr.includes('retailer') ||
      roleStr.includes('distributor') ||
      roleStr.includes('staff') ||
      roleStr.includes('b2b') ||
      roleStr.includes('wholesale') ||
      roleStr.includes('dealer') ||
      user.is_reseller === true ||
      user.is_retailer === true ||
      user.is_distributor === true ||
      user.is_b2b === true ||
      user.creditPaymentEnabled === true ||
      parseFloat(user.creditLimit || user.credit_limit || 0) > 0 ||
      parseFloat(user.availableCredit || user.available_credit || 0) > 0
    ))
  );

  // Pricing & Delivery Calculations
  const subtotal = useMemo(() => {
    return cartItems.reduce((acc, item) => acc + item.price * item.quantity, 0);
  }, [cartItems]);

  const deliveryInfo = useMemo(() => {
    // For Resellers, Retailers, Distributors & Credit Accounts: Delivery is 100% FREE for all locations!
    if (subtotal === 0 || isB2BUser) {
      return { charge: 0, isFree: true, threshold: 0, remaining: 0, minOrder: 0, stateName: selectedState || 'Tamil Nadu' };
    }

    const stateClean = (selectedState || 'Tamil Nadu').trim().toLowerCase();

    // 1. Tamil Nadu & all TN Districts
    const tnDistricts = [
      'tamil nadu', 'tamilnadu', 'tn', 'chennai', 'erode', 'coimbatore', 'madurai',
      'salem', 'tiruppur', 'trichy', 'tiruchirappalli', 'tirunelveli', 'vellore',
      'thanjavur', 'dindigul', 'kanchipuram', 'cuddalore', 'thoothukudi', 'namakkal',
      'dharmapuri', 'krishnagiri', 'karur', 'pudukkottai', 'sivaganga', 'ramanathapuram',
      'virudhunagar', 'theni', 'nilgiris', 'ooty', 'kanyakumari', 'tiruvallur',
      'tiruvannamalai', 'viluppuram', 'kallakurichi', 'ranipet', 'tirupathur', 'chengalpattu',
      'tenkasi', 'mayiladuthurai', 'nagapattinam', 'ariyalur', 'perambalur',
      'sathyamangalam', 'puliampatti', 'gobichettipalayam', 'pollachi', 'mettupalayam',
      'தமிழ்நாடு', 'சென்னை', 'ஈரோடு', 'கோவை', 'மதுரை', 'சேலம்', 'திருச்சி'
    ];
    const isTN = tnDistricts.some(k => stateClean.includes(k));

    // Dynamic Shipping from backend /shipping-charge/ API
    if (Array.isArray(shippingRates) && shippingRates.length > 0) {
      const matched = shippingRates.find(r => {
        const sName = (r.state_name || '').toLowerCase();
        const sCode = (r.state_code || '').toLowerCase();
        if (isTN && (sCode === 'tn' || sName.includes('tamil nadu'))) return true;
        return (
          sName === stateClean ||
          sCode === stateClean ||
          stateClean.includes(sName) ||
          sName.includes(stateClean)
        );
      });

      if (matched) {
        const rateAmount = parseFloat(matched.shipping_amount) || 0;
        const freeThreshold = parseFloat(matched.free_above) || 0;
        const isFree = freeThreshold > 0 && subtotal >= freeThreshold;
        return {
          charge: isFree ? 0 : rateAmount,
          isFree,
          threshold: freeThreshold,
          remaining: isFree ? 0 : Math.max(0, freeThreshold - subtotal),
          minOrder: 0,
          stateName: matched.state_name,
          stateCode: matched.state_code,
        };
      }
    }

    // Default Fallback
    if (isTN || !selectedState) {
      const isFree = subtotal >= 750;
      return {
        charge: isFree ? 0 : 50,
        isFree,
        threshold: 750,
        remaining: isFree ? 0 : Math.max(0, 750 - subtotal),
        minOrder: 0,
        stateName: 'Tamil Nadu',
      };
    }

    return {
      charge: 200,
      isFree: subtotal >= 1000,
      threshold: 1000,
      remaining: Math.max(0, 1000 - subtotal),
      minOrder: 0,
      stateName: selectedState,
    };
  }, [subtotal, selectedState, shippingRates, isB2BUser]);

  const deliveryCharge = isB2BUser ? 0 : deliveryInfo.charge;
  const grandTotal = isB2BUser ? subtotal : (subtotal + deliveryCharge);
  const totalItemCount = cartItems.reduce((acc, item) => acc + item.quantity, 0);

  return (
    <CartContext.Provider
      value={{
        cartItems,
        totalItemCount,
        subtotal,
        deliveryCharge,
        deliveryInfo,
        grandTotal,
        selectedState,
        setSelectedState,
        shippingRates,
        loadShippingRates,
        selectedAddressId,
        setSelectedAddressId,
        addToCart,
        updateQuantity,
        removeFromCart,
        clearCart,
        syncRemoteCart,
        isLoading,
        showNotification: triggerCartNotification,
      }}
    >
      {children}
      {toastInfo && (
        <Animated.View
          pointerEvents="none"
          style={[
            toastStyles.container,
            {
              transform: [{ translateY: toastAnim }],
              opacity: toastOpacity,
            },
          ]}
        >
          <View style={toastStyles.iconBadge}>
            <Text style={toastStyles.checkmark}>✓</Text>
          </View>
          <View style={toastStyles.textCol}>
            <Text style={toastStyles.title}>Added to cart successfully!</Text>
            {toastInfo.productName ? (
              <Text style={toastStyles.subtitle} numberOfLines={1}>
                {toastInfo.productName}
              </Text>
            ) : null}
          </View>
        </Animated.View>
      )}
    </CartContext.Provider>
  );
};

const toastStyles = StyleSheet.create({
  container: {
    position: 'absolute',
    top: 54,
    left: 16,
    right: 16,
    zIndex: 999999,
    backgroundColor: '#0F382C',
    borderRadius: 16,
    paddingHorizontal: 16,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.28,
    shadowRadius: 8,
    elevation: 12,
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.22)',
  },
  iconBadge: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#22C55E',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  checkmark: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '900',
  },
  textCol: {
    flex: 1,
  },
  title: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '800',
    letterSpacing: 0.2,
  },
  subtitle: {
    color: '#C2E5D4',
    fontSize: 11.5,
    fontWeight: '600',
    marginTop: 1,
  },
});

export const useCart = () => useContext(CartContext);

export default CartContext;
