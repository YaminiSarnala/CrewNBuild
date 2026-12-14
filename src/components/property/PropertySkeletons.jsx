// Skeleton loaders for Buy & Sell: grey shapes where the content will appear,
// with a soft light sweeping across them (one shared animation, so every shape
// in a group shimmers together).
import { createContext, useContext, useEffect, useRef, useState } from 'react'
import { Animated, Easing, StyleSheet, View, useWindowDimensions } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { LinearGradient } from 'expo-linear-gradient'
import { createStyles, currentPalette } from '../../theme/createStyles'

const Sweep = createContext(null)

/** Runs the shimmer for the shapes inside it. */
function ShimmerGroup({ children }) {
  const progress = useRef(new Animated.Value(0)).current
  useEffect(() => {
    const loop = Animated.loop(Animated.timing(progress, { toValue: 1, duration: 1200, easing: Easing.inOut(Easing.ease), useNativeDriver: true }))
    loop.start()
    return () => loop.stop()
  }, [progress])
  return <Sweep.Provider value={progress}>{children}</Sweep.Provider>
}

/** One grey shape. `width` may be a number or a percentage string. */
export function Bone({ width = '100%', height = 12, radius = 6, style }) {
  const progress = useContext(Sweep)
  const [boxWidth, setBoxWidth] = useState(0)
  const dark = currentPalette().card !== '#ffffff'
  const band = Math.max(80, boxWidth * 0.6)
  const translateX = progress && boxWidth
    ? progress.interpolate({ inputRange: [0, 1], outputRange: [-band, boxWidth] })
    : 0
  return (
    <View
      onLayout={(event) => setBoxWidth(event.nativeEvent.layout.width)}
      style={[styles.bone, { width, height, borderRadius: radius }, style]}
    >
      {boxWidth ? (
        <Animated.View style={[StyleSheet.absoluteFill, { width: band, transform: [{ translateX }] }]}>
          <LinearGradient
            colors={dark ? ['transparent', 'rgba(255,255,255,0.08)', 'transparent'] : ['transparent', 'rgba(255,255,255,0.75)', 'transparent']}
            start={{ x: 0, y: 0.5 }}
            end={{ x: 1, y: 0.5 }}
            style={StyleSheet.absoluteFill}
          />
        </Animated.View>
      ) : null}
    </View>
  )
}

function CardSkeleton({ manage }) {
  return (
    <View style={styles.card}>
      <Bone height={190} radius={0} />
      <View style={styles.cardBody}>
        <View style={styles.row}>
          <Bone width="38%" height={20} />
          <Bone width={70} height={14} />
        </View>
        <Bone width="72%" height={15} style={{ marginTop: 10 }} />
        <Bone width="50%" height={12} style={{ marginTop: 9 }} />
        <View style={[styles.row, { marginTop: 12, justifyContent: 'flex-start', gap: 8 }]}>
          <Bone width={78} height={24} radius={12} />
          <Bone width={64} height={24} radius={12} />
          <Bone width={84} height={24} radius={12} />
        </View>
        <View style={styles.buttons}>
          <Bone height={36} radius={10} style={{ flex: 1 }} width={undefined} />
          {manage ? <Bone height={36} radius={10} style={{ flex: 1 }} width={undefined} /> : null}
        </View>
      </View>
    </View>
  )
}

/** Listing cards while the list loads (Buy results, the seller's listings). */
export function ListingCardsSkeleton({ count = 3, manage = false }) {
  return (
    <ShimmerGroup>
      <View accessibilityRole="progressbar" accessibilityLabel="Loading">
        {Array.from({ length: count }, (_, index) => <CardSkeleton key={index} manage={manage} />)}
      </View>
    </ShimmerGroup>
  )
}

/** A short bar, e.g. in place of "24 properties found". */
export function LineSkeleton({ width = 140, height = 12, style }) {
  return <ShimmerGroup><Bone width={width} height={height} style={style} /></ShimmerGroup>
}

/** Place suggestions loading in the search page: rows like the real ones. */
export function SuggestionsSkeleton({ count = 3 }) {
  return (
    <ShimmerGroup>
      <View style={styles.suggestBox} accessibilityRole="progressbar" accessibilityLabel="Loading">
        {Array.from({ length: count }, (_, index) => (
          <View key={index} style={[styles.suggestRow, index ? styles.suggestLine : null]}>
            <Bone width={32} height={32} radius={16} />
            <View style={{ flex: 1, gap: 7 }}>
              <Bone width={index === 1 ? '45%' : '60%'} height={13} />
              <Bone width={index === 2 ? '30%' : '40%'} height={10} />
            </View>
          </View>
        ))}
      </View>
    </ShimmerGroup>
  )
}

/** The property page before its listing arrives. */
export function PropertyDetailSkeleton() {
  const insets = useSafeAreaInsets()
  const { width } = useWindowDimensions()
  return (
    <ShimmerGroup>
      <View style={styles.screen} accessibilityRole="progressbar" accessibilityLabel="Loading">
        <Bone height={Math.round(width * 0.75) + insets.top} radius={0} />
        <View style={styles.detailBody}>
          <Bone width="45%" height={26} />
          <Bone width="80%" height={18} style={{ marginTop: 14 }} />
          <Bone width="60%" height={13} style={{ marginTop: 10 }} />
          <View style={styles.grid}>
            {Array.from({ length: 6 }, (_, index) => (
              <View key={index} style={styles.gridCell}>
                <Bone width={28} height={28} radius={8} />
                <Bone width="70%" height={10} style={{ marginTop: 8 }} />
                <Bone width="50%" height={13} style={{ marginTop: 6 }} />
              </View>
            ))}
          </View>
          <Bone width="35%" height={16} style={{ marginTop: 22 }} />
          <Bone height={12} style={{ marginTop: 12 }} />
          <Bone height={12} style={{ marginTop: 8 }} />
          <Bone width="70%" height={12} style={{ marginTop: 8 }} />
          <View style={[styles.seller, { marginTop: 22 }]}>
            <Bone width={44} height={44} radius={22} />
            <View style={{ flex: 1, gap: 8 }}>
              <Bone width="50%" height={14} />
              <Bone width="30%" height={11} />
            </View>
          </View>
        </View>
      </View>
    </ShimmerGroup>
  )
}

const styles = createStyles((c) => ({
  bone: { overflow: 'hidden', backgroundColor: c.card === '#ffffff' ? '#e8edf3' : c.muted },
  card: { marginBottom: 14, overflow: 'hidden', borderRadius: 18, borderWidth: 1, borderColor: c.border, backgroundColor: c.card },
  cardBody: { padding: 14 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  buttons: { marginTop: 14, paddingTop: 12, borderTopWidth: 1, borderColor: c.borderSoft, flexDirection: 'row', gap: 8 },
  suggestBox: { marginTop: 12, overflow: 'hidden', borderRadius: 14, borderWidth: 1, borderColor: c.border, backgroundColor: c.card },
  suggestRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 12 },
  suggestLine: { borderTopWidth: 1, borderColor: c.borderSoft },
  screen: { flex: 1, backgroundColor: c.canvas },
  detailBody: { padding: 18 },
  grid: { marginTop: 20, flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  gridCell: { width: '31%', borderRadius: 14, borderWidth: 1, borderColor: c.border, backgroundColor: c.card, padding: 10 },
  seller: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 16, borderWidth: 1, borderColor: c.border, backgroundColor: c.card, padding: 14 },
}))
