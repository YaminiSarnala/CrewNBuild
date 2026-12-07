// The Terms / Privacy versions a new account accepts. The server's /auth/signup
// requires accept_terms, terms_version and privacy_version and refuses an old
// version ("terms_version_outdated"). The versions come from the same
// legalDocuments.json the Legal screen shows, so the text a person reads and
// the version they accept are always the same. When the web publishes new legal
// documents, copy them into legalDocuments.json.
import legalDocuments from './legalDocuments.json'

export const TERMS_VERSION = legalDocuments.terms.version
export const PRIVACY_VERSION = legalDocuments.privacy.version

export const termsAcceptance = () => ({
  accept_terms: true,
  terms_version: TERMS_VERSION,
  privacy_version: PRIVACY_VERSION,
})
