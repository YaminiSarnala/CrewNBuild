// Add property / Edit property, full screen (from Buy & Sell → Sell → Add
// property, or Edit on a listing's own screen). The form is ListingForm; saving
// creates or updates the listing, replaces its gallery, publishes it when asked,
// then goes back (the list and the listing re-read themselves on focus).
//
// Route params: listing (the full listing when editing; absent to add),
// projects + defaultCountry; listingType RENT starts a new listing for rent
// (Rent Property), anything else for sale.
import { View } from 'react-native'
import ScreenHeader from '../../components/ScreenHeader'
import { ListingForm, saveListingWithGallery } from '../../components/builder/PropertySellSection'
import { useLanguage } from '../../i18n/LanguageContext'
import { createStyles } from '../../theme/createStyles'

export default function PropertyFormScreen({ navigation, route }) {
  const { t } = useLanguage()
  const { listing = null, projects = [], defaultCountry = 'India', listingType = 'SALE' } = route.params || {}
  const editing = Boolean(listing?.id)

  const save = async (payload, galleryUrls, options) => {
    await saveListingWithGallery({ editingListing: editing ? listing : null, payload, galleryUrls, t, ...options })
    navigation.goBack()
  }

  return (
    <View style={styles.screen}>
      <ScreenHeader
        title={editing ? t('property.form.editTitle') : t(listingType === 'RENT' ? 'property.form.addRentTitle' : 'property.form.addTitle')}
        subtitle={t('mobile.account.property.draftNote')}
        onBack={() => navigation.goBack()}
      />
      <ListingForm
        key={listing?.id || 'new'}
        listing={listing}
        projects={projects}
        defaultCountry={defaultCountry}
        initialListingType={listingType}
        onSaved={save}
        onCancel={() => navigation.goBack()}
      />
    </View>
  )
}

const styles = createStyles((c) => ({
  screen: { flex: 1, backgroundColor: c.canvas },
}))
