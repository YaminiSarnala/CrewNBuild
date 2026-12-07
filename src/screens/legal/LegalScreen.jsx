// Terms and Conditions / Privacy Policy (web pages/site/LegalPage.jsx), opened
// from the signup consent line. Route param `document` = 'terms' | 'privacy'.
// The text is legalDocuments.json copied from the web as it is: English only,
// as on the web, which marks the page lang="en".
import { View, Text, ScrollView, Linking } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import ScreenHeader from '../../components/ScreenHeader'
import { createStyles } from '../../theme/createStyles'
import legalDocuments from './legalDocuments.json'

const SUPPORT_EMAIL = 'support@crewnbuild.com'

function Section({ heading, children }) {
  return (
    <View style={styles.section}>
      <Text style={styles.heading}>{heading}</Text>
      {children}
    </View>
  )
}

export default function LegalScreen({ navigation, route }) {
  const insets = useSafeAreaInsets()
  const documentKey = route?.params?.document === 'privacy' ? 'privacy' : 'terms'
  const { title, sections, contactHeading } = legalDocuments[documentKey]

  return (
    <View style={styles.screen}>
      <ScreenHeader title={title} onBack={() => navigation.goBack()} />
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: 32 + insets.bottom }]}>
        <View style={styles.card}>
          {sections.map(({ heading, paragraphs }) => (
            <Section key={heading} heading={heading}>
              {paragraphs.map((paragraph) => (
                <Text key={paragraph} style={styles.paragraph}>{paragraph}</Text>
              ))}
            </Section>
          ))}
          <Section heading={contactHeading}>
            <Text style={styles.paragraph}>
              {'If you have any questions, comments or feedback about our legal policies, please contact us at '}
              <Text style={styles.link} onPress={() => Linking.openURL(`mailto:${SUPPORT_EMAIL}`)} accessibilityRole="link">
                {SUPPORT_EMAIL}
              </Text>
              {'. We appreciate your feedback and are happy to assist you.'}
            </Text>
          </Section>
        </View>
      </ScrollView>
    </View>
  )
}

const styles = createStyles((c) => ({
  screen: { flex: 1, backgroundColor: c.canvas },
  content: { padding: 16, width: '100%', maxWidth: 760, alignSelf: 'center' },
  card: { gap: 24, borderRadius: 16, borderWidth: 1, borderColor: c.border, backgroundColor: c.card, paddingHorizontal: 18, paddingVertical: 22 },
  section: { gap: 8 },
  heading: { fontSize: 17, lineHeight: 23, fontFamily: 'Manrope_800ExtraBold', color: c.brandText },
  paragraph: { fontSize: 14.5, lineHeight: 24, fontFamily: 'Inter_400Regular', color: c.text },
  link: { fontFamily: 'Inter_700Bold', color: c.brandText, textDecorationLine: 'underline' },
}))
