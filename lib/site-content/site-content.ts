import 'server-only'
import { cache } from 'react'
import { cookies, draftMode } from 'next/headers'
import { loadSiteSnapshot, type AdapterConfig } from './transport'
import { PREVIEW_COOKIE } from './preview-cookie'
import { activeSiteLocales, localePath } from '@/lib/i18n'
import { siteUrl } from '@/lib/site-url'

export { PREVIEW_COOKIE }

async function readPreviewSession(): Promise<string | null> {
  try {
    const { isEnabled } = await draftMode()
    if (!isEnabled) return null
    return await readPreviewSession()
  } catch {
    return null
  }
}

export const isSitePreviewEnabled = cache(async (): Promise<boolean> => Boolean(await readPreviewSession()))

export function adapterConfig(): AdapterConfig {
  const adminUrl = process.env.NEXT_PUBLIC_ADMIN_URL?.trim() || 'https://admin.globle-trade.com'
  const tenantId = process.env.NEXT_PUBLIC_TENANT_ID?.trim()
  const domain = process.env.SITE_CONTENT_DOMAIN?.trim()
  const integrationKey = process.env.SITE_CONTENT_INTEGRATION_KEY?.trim()
  if (!tenantId || !domain || !integrationKey) throw new Error('Site content adapter is not configured')
  return { adminUrl, tenantId, domain, integrationKey }
}
export const getSiteContent = cache(async (locale: string) => {
  const session = await readPreviewSession()
  return loadSiteSnapshot(adapterConfig(), locale, session)
})
export async function siteContentMetadata(path: string, locale: string) {
  const snapshot = await getSiteContent(locale)
  const page = snapshot?.pages.find(page => page.path === path)
  const seo = page?.modules.find(module => module.type === 'seo')?.values
  const preview = await isSitePreviewEnabled()
  const locales = await activeSiteLocales()
  const languages = Object.fromEntries(locales.map(language => [language, siteUrl(localePath(path, language))]))
  if (locales.length > 1) languages['x-default'] = siteUrl(path)
  return {
    ...(typeof seo?.title === 'string' && seo.title ? { title: seo.title } : {}),
    ...(typeof seo?.description === 'string' && seo.description ? { description: seo.description } : {}),
    ...(locales.length > 1 ? { alternates: { canonical: siteUrl(localePath(path, locale)), languages } } : {}),
    ...(preview ? { robots: { index: false, follow: false } } : {}),
  }
}
