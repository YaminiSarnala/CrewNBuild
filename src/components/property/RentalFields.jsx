// The Sell form's rental terms, shown only for a listing for rent, right under
// its monthly rent: security deposit, whether maintenance is in the rent,
// available from, lease / lock-in / notice in months, brokerage (none, a fixed
// amount or months of rent: only the one that fits is asked) and the preferred
// tenants ("Any" stands alone). Every one is optional; the server checks again.
import { Text, View } from 'react-native'
import { KeyRound } from 'lucide-react-native'
import { LabeledInput } from '../builder/BuilderUi'
import { DateField } from '../form'
import { FormSection, OptionChips } from './ListingExtraFields'
import {
  BROKERAGE_TYPES, MAX_BROKERAGE_MONTHS, MAX_LEASE_MONTHS, MAX_NOTICE_MONTHS, PREFERRED_TENANTS, toggleTenant,
} from './rentalTerms'
import { useLanguage } from '../../i18n/LanguageContext'
import { createStyles } from '../../theme/createStyles'

const pad = (n) => String(n).padStart(2, '0')
const dayKey = (date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
const daysFromToday = (days) => {
  const date = new Date()
  date.setDate(date.getDate() + days)
  return dayKey(date)
}

/** Whole months only, at most `max`. */
const monthsInput = (value, max) => {
  const digits = value.replace(/\D/g, '').slice(0, 3)
  return digits && Number(digits) > max ? String(max) : digits
}

/** `fields` the form's visible fields (listingFields.fieldsFor); nothing for a sale. */
export default function RentalFields({ details, fields, update, numeric, errors = {} }) {
  const { t } = useLanguage()
  if (!fields.has('security_deposit_amount')) return null
  const yesNo = [{ id: true, label: t('dash.common.yes') }, { id: false, label: t('dash.common.no') }]
  const lockInOver = Number(details.lock_in_months) > 0 && Number(details.lease_months) > 0
    && Number(details.lock_in_months) > Number(details.lease_months)
  const brokerageMonths = (value) => {
    const cleaned = value.replace(/[^\d.]/g, '').replace(/(\..*)\./g, '$1')
    update('brokerage_months', cleaned && Number(cleaned) > MAX_BROKERAGE_MONTHS ? String(MAX_BROKERAGE_MONTHS) : cleaned)
  }

  return (
    <FormSection Icon={KeyRound} title={t('property.section.rental')}>
      <LabeledInput
        label={t('property.field.security_deposit_amount')}
        value={details.security_deposit_amount}
        onChangeText={numeric('security_deposit_amount')}
        keyboardType="decimal-pad"
      />

      <Text style={styles.label}>{t('property.field.is_maintenance_included')}</Text>
      <OptionChips
        options={yesNo}
        value={details.is_maintenance_included}
        clearable
        onChange={(value) => update('is_maintenance_included', value === '' ? null : value)}
      />

      <View style={{ marginTop: 12 }}>
        <DateField
          label={t('property.field.available_on')}
          value={details.available_on}
          onChange={(value) => update('available_on', value || '')}
          min={daysFromToday(-365)}
          max={daysFromToday(730)}
        />
      </View>

      <View style={styles.twoCol}>
        <View style={styles.col}>
          <LabeledInput
            label={t('property.field.lease_months')}
            value={details.lease_months}
            onChangeText={(value) => update('lease_months', monthsInput(value, MAX_LEASE_MONTHS))}
            keyboardType="number-pad"
          />
        </View>
        <View style={styles.col}>
          <LabeledInput
            label={t('property.field.lock_in_months')}
            value={details.lock_in_months}
            onChangeText={(value) => update('lock_in_months', monthsInput(value, MAX_LEASE_MONTHS))}
            keyboardType="number-pad"
            error={lockInOver ? t('property.rent.lockInOverLease') : errors.lock_in_months}
          />
        </View>
      </View>
      <LabeledInput
        label={t('property.field.notice_months')}
        value={details.notice_months}
        onChangeText={(value) => update('notice_months', monthsInput(value, MAX_NOTICE_MONTHS))}
        keyboardType="number-pad"
      />

      <Text style={styles.label}>{t('property.field.brokerage_type')}</Text>
      <OptionChips
        options={BROKERAGE_TYPES.map((id) => ({ id, label: t(`property.brokerage.${id}`) }))}
        value={details.brokerage_type}
        clearable
        onChange={(value) => update('brokerage_type', value)}
      />
      {fields.has('brokerage_amount') ? (
        <View style={{ marginTop: 12 }}>
          <LabeledInput
            label={t('property.field.brokerage_amount')}
            value={details.brokerage_amount}
            onChangeText={numeric('brokerage_amount')}
            keyboardType="decimal-pad"
          />
        </View>
      ) : null}
      {fields.has('brokerage_months') ? (
        <View style={{ marginTop: 12 }}>
          <LabeledInput
            label={t('property.field.brokerage_months')}
            value={details.brokerage_months}
            onChangeText={brokerageMonths}
            keyboardType="decimal-pad"
          />
        </View>
      ) : null}

      <Text style={[styles.label, { marginTop: 14 }]}>{t('property.field.preferred_tenants')}</Text>
      <OptionChips
        multi
        options={PREFERRED_TENANTS.map((id) => ({ id, label: t(`property.tenant.${id}`) }))}
        value={details.preferred_tenants || []}
        // Tapping goes through toggleTenant, so "Any" replaces the others and the other way round.
        onChange={(next) => {
          const chosen = details.preferred_tenants || []
          const tapped = next.find((id) => !chosen.includes(id)) || chosen.find((id) => !next.includes(id))
          if (tapped) update('preferred_tenants', toggleTenant(chosen, tapped))
        }}
      />
    </FormSection>
  )
}

const styles = createStyles((c) => ({
  label: { marginTop: 4, marginBottom: 8, fontSize: 12.5, fontFamily: 'Inter_700Bold', color: c.textSecondary },
  twoCol: { flexDirection: 'row', gap: 10 },
  col: { flex: 1, minWidth: 0 },
}))
