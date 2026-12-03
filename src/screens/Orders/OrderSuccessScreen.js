/**
 * Order Success Screen for Dharani Herbbals
 */

import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ScrollView, Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon } from '../../components/common/Icons';
import { COLORS, SPACING, RADIUS, SHADOWS } from '../../constants/theme';
import { useLanguage } from '../../context/LanguageContext';

export const OrderSuccessScreen = ({ route, navigation }) => {
  const insets = useSafeAreaInsets();
  const { isTamil, t } = useLanguage();
  const {
    orderId = 'DH-918273',
    totalAmount = 0,
    paymentMethod = 'cod',
    shippingAddress = '',
    itemCount = 1,
  } = route?.params || {};

  const topPadding = Math.max(insets.top + 20, Platform.OS === 'android' ? 44 : 50);

  return (
    <View style={styles.container}>
      <ScrollView
        contentContainerStyle={[styles.scrollContent, { paddingTop: topPadding }]}
        showsVerticalScrollIndicator={false}
      >
        {/* Celebratory Botanical Halo */}
        <View style={styles.successHalo}>
          <View style={styles.successCircle}>
            <Icon name="check" size={38} color="#FFFFFF" />
          </View>
        </View>

        <Text style={styles.title}>{isTamil ? 'ஆர்டர் உறுதி செய்யப்பட்டது!' : 'Order Confirmed!'}</Text>
        <Text style={styles.subtitle}>
          {isTamil
            ? 'தரணி ஹெர்பல்ஸை நம்பியதற்கு நன்றி. உங்கள் தூய மூலிகை தயாரிப்புகள் பாரம்பரிய முறையில் தயார் செய்யப்படுகின்றன.'
            : 'Thank you for trusting Dharani Herbbals. Your pure herbal formulations are being prepared with traditional Siddha care.'}
        </Text>

        {/* Order Details Receipt Card */}
        <View style={styles.orderCard}>
          <View style={styles.orderReceiptHeader}>
            <Text style={styles.receiptTitle}>{isTamil ? 'ஆர்டர் ரசீது' : 'Order Receipt'}</Text>
            <View style={styles.orderIdBadge}>
              <Text style={styles.orderIdBadgeText}>#{orderId}</Text>
            </View>
          </View>

          <View style={styles.divider} />

          <View style={styles.detailRow}>
            <Text style={styles.label}>{isTamil ? 'செலுத்தப்பட்ட / செலுத்த வேண்டிய தொகை' : 'Total Amount Paid/Due'}</Text>
            <Text style={styles.priceValue}>₹{parseFloat(totalAmount).toFixed(0)}</Text>
          </View>

          <View style={styles.detailRow}>
            <Text style={styles.label}>{isTamil ? 'பணம் செலுத்திய முறை' : 'Payment Method'}</Text>
            <Text style={styles.value}>
              {typeof paymentMethod === 'string' && (paymentMethod.includes('Credit') || paymentMethod.includes('கிரெடிட்'))
                ? paymentMethod
                : paymentMethod === 'cod'
                ? (isTamil ? 'பொருளைப் பெற்றதும் பணம் (COD)' : 'Cash on Delivery (COD)')
                : (isTamil ? 'ஆன்லைன் பேமெண்ட் (PayGlocal)' : 'Online Payment (PayGlocal)')}
            </Text>
          </View>

          <View style={styles.detailRow}>
            <Text style={styles.label}>{isTamil ? 'தேர்ந்தெடுக்கப்பட்ட பொருட்கள்' : 'Formulations Selected'}</Text>
            <Text style={styles.value}>{itemCount} {isTamil ? 'தயாரிப்பு(கள்)' : 'Product(s)'}</Text>
          </View>

          <View style={styles.divider} />

          <View style={styles.addressBlock}>
            <Text style={styles.addressLabel}>{isTamil ? 'டெலிவரி முகவரி:' : 'Shipping Destination:'}</Text>
            <Text style={styles.addressText}>{shippingAddress}</Text>
          </View>
        </View>

        {/* Delivery Timeline info */}
        <View style={styles.timelineCard}>
          <View style={styles.truckIconBadge}>
            <Icon name="truck" size={18} color="#1B4D3E" />
          </View>
          <View style={styles.timelineInfo}>
            <Text style={styles.timelineTitle}>{isTamil ? 'எதிர்பார்க்கப்படும் டெலிவரி காலம்' : 'Estimated Dispatch & Delivery'}</Text>
            <Text style={styles.timelineText}>
              {isTamil
                ? 'தமிழ்நாட்டிற்கு 2-4 வேலை நாட்கள் • மற்ற மாநிலங்களுக்கு 4-6 நாட்கள்'
                : '2-4 business days for Tamil Nadu • 4-6 days for other states'}
            </Text>
          </View>
        </View>

        {/* Actions */}
        <View style={styles.actions}>
          <TouchableOpacity
            style={styles.trackBtn}
            onPress={() => navigation.navigate('OrderTrackingScreen', { orderId })}
            activeOpacity={0.88}
          >
            <Text style={styles.trackBtnText}>{isTamil ? 'ஆர்டரை கண்காணிக்கவும் ›' : 'Track Order Live ›'}</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.homeBtn}
            onPress={() => navigation.navigate('MainTabs', { screen: 'HomeTab' })}
            activeOpacity={0.8}
          >
            <Text style={styles.homeBtnText}>{isTamil ? 'ஷாப்பிங்கை தொடர்க' : 'Return to Shopping'}</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FAF8F5',
  },
  scrollContent: {
    padding: SPACING.xl,
    alignItems: 'center',
    paddingBottom: SPACING.hero,
  },
  successHalo: {
    width: 96,
    height: 96,
    borderRadius: 48,
    backgroundColor: '#EBF2ED',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: SPACING.md,
    borderWidth: 2,
    borderColor: 'rgba(27, 77, 62, 0.15)',
  },
  successCircle: {
    width: 76,
    height: 76,
    borderRadius: 38,
    backgroundColor: '#1B4D3E',
    justifyContent: 'center',
    alignItems: 'center',
    ...SHADOWS.medium,
  },
  title: {
    fontSize: 24,
    fontWeight: '900',
    color: '#1B4D3E',
    marginBottom: 6,
    letterSpacing: -0.3,
  },
  subtitle: {
    fontSize: 13,
    color: '#5A6E62',
    textAlign: 'center',
    lineHeight: 19,
    marginBottom: SPACING.xl,
    maxWidth: 320,
  },
  orderCard: {
    width: '100%',
    maxWidth: 440,
    backgroundColor: '#FFFFFF',
    borderRadius: RADIUS.xl,
    padding: SPACING.lg,
    borderWidth: 1,
    borderColor: 'rgba(27, 77, 62, 0.08)',
    marginBottom: SPACING.md,
    ...SHADOWS.small,
  },
  orderReceiptHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  receiptTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#14231A',
  },
  orderIdBadge: {
    backgroundColor: '#EBF2ED',
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: RADIUS.full,
  },
  orderIdBadgeText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#1B4D3E',
  },
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginVertical: 5,
  },
  label: {
    fontSize: 13,
    color: '#5A6E62',
  },
  value: {
    fontSize: 13,
    color: '#14231A',
    fontWeight: '700',
  },
  priceValue: {
    fontSize: 17,
    color: '#1B4D3E',
    fontWeight: '900',
  },
  divider: {
    height: 1,
    backgroundColor: 'rgba(27, 77, 62, 0.08)',
    marginVertical: 10,
  },
  addressBlock: {
    marginTop: 2,
  },
  addressLabel: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#8A9E92',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  addressText: {
    fontSize: 12.5,
    color: '#14231A',
    marginTop: 3,
    lineHeight: 17,
    fontWeight: '500',
  },
  timelineCard: {
    width: '100%',
    backgroundColor: '#EBF2ED',
    borderRadius: RADIUS.xl,
    padding: SPACING.md + 2,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: 1,
    borderColor: 'rgba(27, 77, 62, 0.12)',
    marginBottom: SPACING.xl,
  },
  truckIconBadge: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#FFFFFF',
    justifyContent: 'center',
    alignItems: 'center',
  },
  timelineInfo: {
    flex: 1,
  },
  timelineTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: '#1B4D3E',
  },
  timelineText: {
    fontSize: 11.5,
    color: '#5A6E62',
    marginTop: 2,
    lineHeight: 15,
  },
  actions: {
    width: '100%',
    gap: 12,
  },
  trackBtn: {
    backgroundColor: '#1B4D3E',
    paddingVertical: 15,
    borderRadius: RADIUS.full,
    alignItems: 'center',
    ...SHADOWS.medium,
  },
  trackBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  homeBtn: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#1B4D3E',
    paddingVertical: 14,
    borderRadius: RADIUS.full,
    alignItems: 'center',
  },
  homeBtnText: {
    color: '#1B4D3E',
    fontSize: 14,
    fontWeight: '800',
  },
});

export default OrderSuccessScreen;

