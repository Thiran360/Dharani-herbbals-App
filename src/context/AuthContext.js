/**
 * Authentication Context for Dharani Herbbals
 * Handles User Profiles, Roles (Customer, Distributor, Reseller),
 * and Dynamic Credit Verification & Management
 */

import React, { createContext, useContext, useState, useEffect } from 'react';
import storage from '../services/storage';
import api from '../services/api';

const AuthContext = createContext();

export const computeCreditFields = (src, fallbackUser = null) => {
  const lim =
    parseFloat(
      src?.creditLimit ??
      src?.credit_limit ??
      fallbackUser?.creditLimit ??
      fallbackUser?.credit_limit ??
      0
    ) || 0;
  const rawBal =
    parseFloat(
      src?.balance ??
      src?.usedBalance ??
      fallbackUser?.balance ??
      fallbackUser?.usedBalance ??
      0
    ) || 0;
  const rawAvVal =
    src?.available_credit ??
    src?.availableCredit ??
    fallbackUser?.available_credit ??
    fallbackUser?.availableCredit;
  const hasExplicitAv =
    rawAvVal !== undefined && rawAvVal !== null && rawAvVal !== '';
  const parsedAv = hasExplicitAv ? parseFloat(rawAvVal) : NaN;
  const effectiveCredit = !Number.isNaN(parsedAv)
    ? Math.max(0, parsedAv)
    : Math.max(0, lim - rawBal);
  const effectiveLimit = lim > 0 ? lim : effectiveCredit;
  const usedBalance = Math.max(0, effectiveLimit - effectiveCredit);
  const hasCredit = Boolean(
    src?.creditPaymentEnabled ??
    src?.credit_payment_enabled ??
    src?.credit_payment ??
    fallbackUser?.creditPaymentEnabled ??
    (effectiveLimit > 0 || effectiveCredit > 0)
  );
  return { effectiveCredit, effectiveLimit, usedBalance, hasCredit };
};

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    loadUserSession();
  }, []);

  const loadUserSession = async () => {
    try {
      const storedUser = await storage.getUser();
      const storedToken = await storage.getToken();

      if (storedUser) {
        // Validate user format
        const cleanUser = storedUser.user || storedUser;
        if (!cleanUser?.id || (typeof cleanUser.id === 'string' && cleanUser.id.startsWith('user-'))) {
          // Stale mock user or missing ID, clean up
          await logout();
        } else {
          // Validate existing session with backend before restoring
          try {
            const isValid = await api.validateSession(cleanUser.id);
            if (isValid) {
              setUser(cleanUser);
              setToken(storedToken);
              // Fetch latest customer credits & role silently
              refreshUserProfile(cleanUser.id, cleanUser.mobile || cleanUser.phone_number).catch(() => {});
            } else {
              console.log('Session invalid on backend. Requiring fresh login.');
              await logout();
            }
          } catch (valErr) {
            if (valErr.isAuthInvalid) {
              console.log('Session expired or user deleted on backend. Requiring fresh login.');
              await logout();
            } else {
              // Non-auth error (e.g. temporary network offline)
              setUser(cleanUser);
              setToken(storedToken);
            }
          }
        }
      }
    } catch (e) {
      console.error('Failed to restore user session:', e);
      await logout();
    } finally {
      setIsLoading(false);
    }
  };

  const refreshUserProfile = async (targetUserId = null, targetMobile = null) => {
    const uid = targetUserId || user?.id;
    const mob = targetMobile || user?.mobile || user?.phone_number;
    if (!uid && !mob) return null;
    if (user?.isGuest) return null;

    try {
      const cust = await api.getCustomer(uid, mob);
      if (cust && (cust.id || cust.name)) {
        const userType = cust.userType || cust.role || cust.user_type || cust.customer_type || cust.category || cust.type || cust.account_type || user?.userType || user?.role || user?.customer_type || 'customer';
        const { effectiveCredit, effectiveLimit, usedBalance, hasCredit } = computeCreditFields(cust, user);

        const updated = {
          ...(user || {}),
          ...cust,
          id: cust.id || uid,
          name: cust.name || user?.name || 'Dharani Customer',
          mobile: cust.phone || cust.mobile || user?.mobile || mob,
          phone_number: cust.phone || cust.mobile || user?.phone_number || mob,
          email: cust.email || user?.email,
          userType: userType,
          role: userType,
          is_reseller: !!(cust.is_reseller || user?.is_reseller || String(userType).toLowerCase().includes('reseller')),
          is_retailer: !!(cust.is_retailer || user?.is_retailer || String(userType).toLowerCase().includes('retailer')),
          is_distributor: !!(cust.is_distributor || user?.is_distributor || String(userType).toLowerCase().includes('distributor')),
          creditPaymentEnabled: hasCredit,
          creditLimit: effectiveLimit,
          balance: usedBalance,
          usedBalance: usedBalance,
          available_credit: effectiveCredit,
          availableCredit: effectiveCredit,
        };
        setUser(updated);
        await storage.setUser(updated);
        return updated;
      }
    } catch (err) {
      console.log('refreshUserProfile non-blocking err:', err.message);
    }
    return null;
  };

  const loginWithMobile = async mobile => {
    return await api.loginWithMobile(mobile);
  };

  const verifyOtp = async ({ mobile, otp, pendingUserId }) => {
    if (!otp || String(otp).trim().length < 4) {
      throw new Error('Please enter a valid OTP code.');
    }

    const res = await api.verifyOtp({ mobile, otp: String(otp).trim(), userId: pendingUserId });

    if (!res || res.success === false) {
      throw new Error(res?.message || 'Invalid OTP code. Please enter the valid code received.');
    }

    // Handle authenticated user payload strictly from backend response
    let cleanUser = null;
    let authToken = null;

    if (res.user && typeof res.user === 'object') {
      const u = Array.isArray(res.user) ? res.user[0] : res.user;
      const userType = u.userType || u.user_type || u.role || u.customer_type || u.category || u.type || u.account_type || res.role || res.user_type || res.customer_type || 'customer';
      const { effectiveCredit, effectiveLimit, usedBalance, hasCredit } = computeCreditFields(u);

      cleanUser = {
        ...u,
        id: u.id || res.user_id || pendingUserId,
        name: u.name || 'Dharani Customer',
        mobile: u.mobile || u.phone_number || res.mobile || mobile,
        phone_number: u.mobile || u.phone_number || res.mobile || mobile,
        email: u.email || null,
        userType: userType,
        role: userType,
        is_reseller: !!(u.is_reseller || String(userType).toLowerCase().includes('reseller')),
        is_retailer: !!(u.is_retailer || String(userType).toLowerCase().includes('retailer')),
        is_distributor: !!(u.is_distributor || String(userType).toLowerCase().includes('distributor')),
        creditPaymentEnabled: hasCredit,
        creditLimit: effectiveLimit,
        balance: usedBalance,
        usedBalance: usedBalance,
        available_credit: effectiveCredit,
        availableCredit: effectiveCredit,
        is_store_member: !!u.is_store_member,
      };
      authToken = res.token || res.access || null;
    } else if (res.id || res.user_id) {
      const userType = res.userType || res.role || res.user_type || res.customer_type || res.category || res.type || res.account_type || 'customer';
      const { effectiveCredit, effectiveLimit, usedBalance, hasCredit } = computeCreditFields(res);

      cleanUser = {
        ...res,
        id: res.id || res.user_id,
        mobile: res.mobile || mobile,
        phone_number: res.mobile || mobile,
        name: res.name || 'Dharani Customer',
        email: res.email || null,
        userType: userType,
        role: userType,
        is_reseller: !!(res.is_reseller || String(userType).toLowerCase().includes('reseller')),
        is_retailer: !!(res.is_retailer || String(userType).toLowerCase().includes('retailer')),
        is_distributor: !!(res.is_distributor || String(userType).toLowerCase().includes('distributor')),
        creditPaymentEnabled: hasCredit,
        creditLimit: effectiveLimit,
        balance: usedBalance,
        usedBalance: usedBalance,
        available_credit: effectiveCredit,
        availableCredit: effectiveCredit,
      };
      authToken = res.token || null;
    } else if (res.data) {
      const u = res.data.user || res.data;
      const userType = u.userType || u.user_type || u.role || u.customer_type || u.category || u.type || u.account_type || res.data.role || res.data.user_type || 'customer';
      const { effectiveCredit, effectiveLimit, usedBalance, hasCredit } = computeCreditFields(u);

      cleanUser = {
        ...u,
        id: u.id || res.user_id || pendingUserId,
        mobile: u.mobile || u.phone_number || mobile,
        phone_number: u.mobile || u.phone_number || mobile,
        name: u.name || 'Dharani Customer',
        email: u.email || null,
        userType: userType,
        role: userType,
        is_reseller: !!(u.is_reseller || String(userType).toLowerCase().includes('reseller')),
        is_retailer: !!(u.is_retailer || String(userType).toLowerCase().includes('retailer')),
        is_distributor: !!(u.is_distributor || String(userType).toLowerCase().includes('distributor')),
        creditPaymentEnabled: hasCredit,
        creditLimit: effectiveLimit,
        balance: usedBalance,
        usedBalance: usedBalance,
        available_credit: effectiveCredit,
        availableCredit: effectiveCredit,
      };
      authToken = res.data.token || null;
    }

    if (!cleanUser || !cleanUser.id) {
      throw new Error(res?.message || 'Could not complete OTP verification.');
    }

    // Clear any prior user artifacts before establishing new authenticated session
    await storage.clearAuth();
    await storage.setAddresses([]);

    setUser(cleanUser);
    setToken(authToken);
    await storage.setUser(cleanUser);
    if (authToken) await storage.setToken(authToken);

    // Refresh live profile details from /customers/{id}/ or /admin/staff/
    refreshUserProfile(cleanUser.id, cleanUser.mobile || cleanUser.phone_number || mobile).catch(() => {});

    return res;
  };

  const guestLogin = async (mobile, name = 'Guest Customer') => {
    const guestUser = {
      id: Date.now(), // Numeric guest ID
      name: name,
      mobile: mobile || '9999999999',
      phone_number: mobile || '9999999999',
      email: `${mobile || 'guest'}@guest.com`,
      userType: 'customer',
      role: 'customer',
      creditPaymentEnabled: false,
      creditLimit: 0,
      balance: 0,
      available_credit: 0,
      isGuest: true,
    };
    setUser(guestUser);
    await storage.setUser(guestUser);
    return guestUser;
  };

  const updateProfile = async (name, email) => {
    if (!user) return;
    const updated = { ...user, name, email };
    setUser(updated);
    await storage.setUser(updated);

    try {
      if (user.id && !user.isGuest) {
        await api.updateCustomer(user.id, { name, email });
      }
    } catch (e) {
      console.warn('Failed to update remote profile:', e.message);
    }
  };

  const logout = async () => {
    setUser(null);
    setToken(null);
    await storage.clearAuth();
    await storage.setAddresses([]);
  };

  const userTypeStr = String(
    user?.userType ||
    user?.role ||
    user?.user_type ||
    user?.customer_type ||
    user?.type ||
    user?.category ||
    user?.account_type ||
    user?.group ||
    ''
  ).toLowerCase().trim();

  const isDistributor = userTypeStr === 'distributor' || userTypeStr.includes('distributor') || user?.is_distributor === true;
  const isReseller = userTypeStr === 'reseller' || userTypeStr.includes('reseller') || user?.is_reseller === true;
  const isRetailer = userTypeStr === 'retailer' || userTypeStr.includes('retailer') || user?.is_retailer === true;
  const isB2B = userTypeStr.includes('b2b') || userTypeStr.includes('wholesale') || userTypeStr.includes('dealer') || user?.is_b2b === true;

  const {
    effectiveCredit: availableCredit,
    effectiveLimit: creditLimit,
    usedBalance,
  } = computeCreditFields(user);
  const hasCreditFacility = Boolean(
    creditLimit > 0 ||
    availableCredit > 0 ||
    user?.creditPaymentEnabled === true ||
    user?.credit_enabled === true ||
    user?.credits_enabled === true
  );

  // STRICT B2B CREDIT ACCOUNT: Reseller, Retailer, Distributor, B2B, or Credit Facility enabled
  // Standard customers have none of these and pay via PayGlocal gateway
  const isCreditAccount = isReseller || isRetailer || isDistributor || isB2B || hasCreditFacility;
  const isDistributorOrReseller = isCreditAccount;
  const creditsEnabled = isCreditAccount ? true : Boolean(user?.creditPaymentEnabled === true || user?.credit_enabled === true);

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        isLoading,
        isAuthenticated: !!user && !user.isGuest,
        isGuest: !!user?.isGuest,
        isDistributor,
        isReseller,
        isRetailer,
        isCreditAccount,
        isDistributorOrReseller,
        creditsEnabled,
        availableCredit,
        creditLimit,
        usedBalance,
        refreshUserProfile,
        loginWithMobile,
        verifyOtp,
        guestLogin,
        updateProfile,
        logout,
        setUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);

export default AuthContext;
