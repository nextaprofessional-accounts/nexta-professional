import { useEffect, useState } from 'react';
import {
  ClientInvoice,
  ClientSite,
  ComplianceConfig,
  InvoiceTemplate,
} from '../../types';
import { formatCurrencyINR } from '../../utils/calculations';
import { findTdsOptionByRate } from '../../utils/compliance';
import { NextaLetterheadLogo } from './NextaLetterheadLogo';

interface InvoiceDocumentPreviewProps {
  invoice: ClientInvoice;
  client?: ClientSite;
  template: InvoiceTemplate;
  complianceConfig?: ComplianceConfig;
  isSamplePreview?: boolean;
}

export function InvoiceDocumentPreview({
  invoice,
  client,
  template,
  complianceConfig,
  isSamplePreview = false,
}: InvoiceDocumentPreviewProps) {
  const [logoError, setLogoError] = useState(false);

  useEffect(() => {
    setLogoError(false);
  }, [template.logoDataUrl]);

  const accent = template.accentColor || '#0F766E';
  const gstMode = complianceConfig?.gstMode || 'cgst_sgst';
  const showGst =
    (complianceConfig?.gstEnabled ?? true) && invoice.gstAmount > 0;
  const showTds =
    template.showTdsBreakdown &&
    (complianceConfig?.tdsEnabled ?? true) &&
    invoice.tdsAmount > 0;
  const displayInvoiceTitle =
    !showGst &&
    !(complianceConfig?.gstEnabled ?? true) &&
    template.invoiceTitle === 'GST Tax Invoice'
      ? 'Invoice'
      : template.invoiceTitle || (showGst ? 'GST Tax Invoice' : 'Invoice');
  const matchedTds = complianceConfig
    ? findTdsOptionByRate(complianceConfig, invoice.tdsRatePct)
    : undefined;
  const tdsSectionLabel = matchedTds?.section
    ? `Sec ${matchedTds.section}`
    : 'TDS';
  const cgstRate = invoice.gstRatePct / 2;
  const sgstRate = invoice.gstRatePct / 2;
  const cgstAmount = Math.round(invoice.gstAmount / 2);
  const sgstAmount = invoice.gstAmount - cgstAmount;
  const effectiveRate =
    invoice.billableHours > 0
      ? Math.round(invoice.subtotal / invoice.billableHours)
      : invoice.subtotal;

  const statusTone =
    invoice.status === 'paid'
      ? 'text-emerald-700'
      : invoice.status === 'overdue'
        ? 'text-red-700'
        : invoice.status === 'sent'
          ? 'text-blue-700'
          : 'text-slate-600';

  const logoHeightClass =
    template.logoSize === 'sm'
      ? 'h-9 max-w-[140px]'
      : template.logoSize === 'lg'
        ? 'h-16 max-w-[240px]'
        : 'h-12 max-w-[190px]';

  const contactBits = [template.phone, template.email, template.website].filter(
    (v) => v && v.trim().length > 0
  );
  const taxBits = [
    template.gstin ? `GSTIN: ${template.gstin}` : '',
    template.pan ? `PAN: ${template.pan}` : '',
    template.stateCode ? `State: ${template.stateCode}` : '',
  ].filter(Boolean);

  const hasBankInfo = Boolean(
    template.bankBeneficiary ||
      template.bankName ||
      template.bankAccountNumber ||
      template.bankIfsc ||
      template.upiId
  );

  const renderLogo = (onDark = false) => {
    if (!template.showLogo) return null;
    if (template.logoDataUrl && !logoError) {
      return (
        <div
          className={`inline-flex items-center shrink-0 ${
            onDark ? 'bg-white/95 px-2.5 py-1.5 rounded-lg' : ''
          }`}
        >
          <img
            src={template.logoDataUrl}
            alt={`${template.companyName} logo`}
            referrerPolicy="no-referrer"
            onError={() => setLogoError(true)}
            className={`${logoHeightClass} w-auto object-contain`}
          />
        </div>
      );
    }
    return (
      <NextaLetterheadLogo
        size={template.logoSize}
        accentColor={accent}
        onDark={onDark}
        companyName={template.companyName}
      />
    );
  };

  const renderCompanyIdentity = (onDark = false) => (
    <div className="space-y-1 min-w-0">
      <p
        className={`text-base sm:text-lg font-bold font-display tracking-tight leading-snug ${
          onDark ? 'text-white' : 'text-slate-900'
        }`}
      >
        {template.companyName || 'Your Company Name'}
      </p>
      {template.tagline && (
        <p className={`text-xs ${onDark ? 'text-white/85' : 'text-slate-600'}`}>
          {template.tagline}
        </p>
      )}
      {template.address && (
        <p
          className={`text-[11px] leading-relaxed whitespace-pre-line ${
            onDark ? 'text-white/80' : 'text-slate-500'
          }`}
        >
          {template.address}
        </p>
      )}
      {template.cityStatePin && (
        <p className={`text-[11px] ${onDark ? 'text-white/80' : 'text-slate-500'}`}>
          {template.cityStatePin}
        </p>
      )}
      {contactBits.length > 0 && (
        <p className={`text-[11px] ${onDark ? 'text-white/80' : 'text-slate-500'}`}>
          {contactBits.join(' · ')}
        </p>
      )}
      {template.showGstinPan && taxBits.length > 0 && (
        <p
          className={`font-mono text-[11px] pt-1 ${
            onDark ? 'text-white/95' : 'text-slate-700'
          }`}
        >
          {taxBits.join(' · ')}
        </p>
      )}
    </div>
  );

  const renderInvoiceMeta = (onDark = false) => (
    <div className="sm:text-right space-y-1 shrink-0">
      <p
        className={`text-[11px] uppercase tracking-wider font-semibold ${
          onDark ? 'text-white/85' : ''
        }`}
        style={onDark ? undefined : { color: accent }}
      >
        {displayInvoiceTitle}
      </p>
      <p
        className={`text-sm font-mono font-semibold tabular-nums ${
          onDark ? 'text-white' : 'text-slate-900'
        }`}
      >
        {invoice.invoiceNumber}
      </p>
      <p
        className={`font-mono text-[11px] tabular-nums ${
          onDark ? 'text-white/85' : 'text-slate-600'
        }`}
      >
        Issued: {invoice.issueDate}
      </p>
      <p
        className={`font-mono text-[11px] tabular-nums ${
          onDark ? 'text-white/85' : 'text-slate-600'
        }`}
      >
        Due: {invoice.dueDate}
      </p>
      <p
        className={`text-[11px] font-semibold capitalize ${
          onDark ? 'text-white' : statusTone
        }`}
      >
        Status: {invoice.status}
        {invoice.paidDate ? ` (${invoice.paidDate})` : ''}
      </p>
    </div>
  );

  return (
    <article
      data-testid="invoice-document-preview"
      className="printable-invoice-sheet bg-white text-slate-800 border border-slate-200 rounded-xl overflow-hidden text-xs"
    >
      {/* Top Accent Bar for Classic Layout */}
      {template.layout === 'classic' && (
        <div className="h-1.5 w-full" style={{ backgroundColor: accent }} />
      )}

      {/* Header Band */}
      {template.layout === 'modern' ? (
        <div
          className="px-6 py-6 text-white"
          style={{ backgroundColor: accent }}
        >
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
            <div className="flex items-start gap-3.5 min-w-0">
              {renderLogo(true)}
              {renderCompanyIdentity(true)}
            </div>
            {renderInvoiceMeta(true)}
          </div>
        </div>
      ) : template.layout === 'minimal' ? (
        <div className="px-6 pt-7 pb-5 border-b border-slate-200">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-5">
            <div className="space-y-3 min-w-0">
              {renderLogo(false)}
              {renderCompanyIdentity(false)}
            </div>
            {renderInvoiceMeta(false)}
          </div>
        </div>
      ) : (
        <div className="px-6 py-6 border-b border-slate-200">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
            <div className="flex items-start gap-3.5 min-w-0">
              {renderLogo(false)}
              {renderCompanyIdentity(false)}
            </div>
            {renderInvoiceMeta(false)}
          </div>
        </div>
      )}

      {/* Body Content */}
      <div className="p-6 space-y-6">
        {isSamplePreview && (
          <div className="px-3 py-2 bg-slate-50 border border-slate-200/80 rounded-lg text-[11px] text-slate-600 flex items-center justify-between gap-2 print:hidden">
            <span>
              Live Template Preview · Sample billing figures shown until you raise a real client invoice.
            </span>
          </div>
        )}

        {/* Bill To & Engagement Metadata */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1">
            <p className="text-[11px] uppercase tracking-wider font-semibold text-slate-500">
              Bill To
            </p>
            <p className="text-sm font-semibold text-slate-900">
              {invoice.clientName}
            </p>
            <p className="text-slate-600">
              {client?.address || 'Client Registered Office Address'}
            </p>
            <p className="text-slate-500">
              Site Code:{' '}
              <span className="font-mono text-slate-700">
                {client?.siteCode || 'CLIENT'}
              </span>
              {client?.city ? ` · ${client.city}` : ''}
            </p>
          </div>
          <div className="sm:text-right space-y-1">
            <p className="text-[11px] uppercase tracking-wider font-semibold text-slate-500">
              Engagement &amp; Tax Details
            </p>
            <p className="text-slate-800 font-medium">
              Billing Period:{' '}
              <span className="font-mono">{invoice.billingMonth}</span>
            </p>
            {template.placeOfSupply && (
              <p className="text-slate-600">
                Place of Supply: {template.placeOfSupply}
              </p>
            )}
            <p className="text-slate-600">Reverse Charge Applicable: No</p>
          </div>
        </div>

        {/* Service Line Items Table */}
        <div className="border border-slate-200 rounded-lg overflow-hidden">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr
                className="border-b border-slate-200 text-[11px] font-semibold"
                style={
                  template.layout === 'minimal'
                    ? { backgroundColor: '#FFFFFF', color: '#475569' }
                    : { backgroundColor: '#F8FAFC', color: '#475569' }
                }
              >
                <th className="py-2.5 px-4">Description of Services</th>
                <th className="py-2.5 px-3 text-right">SAC</th>
                {template.showHoursColumn && (
                  <>
                    <th className="py-2.5 px-3 text-right">Hours</th>
                    <th className="py-2.5 px-3 text-right">Avg Rate</th>
                  </>
                )}
                <th className="py-2.5 px-4 text-right">Taxable Value</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              <tr>
                <td className="py-3.5 px-4">
                  <p className="font-semibold text-slate-900">
                    {invoice.workScope}
                  </p>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    {template.showHoursColumn
                      ? `Professional engagement services for ${invoice.billingMonth}.`
                      : `Agreed professional fee for ${invoice.billingMonth}.`}
                  </p>
                </td>
                <td className="py-3.5 px-3 text-right font-mono tabular-nums text-slate-600 whitespace-nowrap">
                  {template.sacCode || '998221'}
                </td>
                {template.showHoursColumn && (
                  <>
                    <td className="py-3.5 px-3 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                      {invoice.billableHours}h
                    </td>
                    <td className="py-3.5 px-3 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                      {formatCurrencyINR(effectiveRate)}/h
                    </td>
                  </>
                )}
                <td className="py-3.5 px-4 text-right font-mono tabular-nums font-semibold text-slate-900 whitespace-nowrap">
                  {formatCurrencyINR(invoice.subtotal)}
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* Settlement Details + Tax Totals */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 pt-1 items-start">
          <div className="space-y-3">
            {template.showBankDetails && (
              <div className="space-y-1 text-slate-600">
                <p
                  className="text-[11px] uppercase tracking-wider font-semibold"
                  style={{ color: accent }}
                >
                  Bank &amp; Settlement Details
                </p>
                {hasBankInfo ? (
                  <>
                    {template.bankBeneficiary && (
                      <p>
                        Beneficiary:{' '}
                        <span className="font-medium text-slate-900">
                          {template.bankBeneficiary}
                        </span>
                      </p>
                    )}
                    {template.bankName && <p>Bank: {template.bankName}</p>}
                    {(template.bankAccountNumber || template.bankIfsc) && (
                      <p className="font-mono text-[11px] text-slate-700">
                        {template.bankAccountNumber
                          ? `A/c No: ${template.bankAccountNumber}`
                          : ''}
                        {template.bankAccountNumber && template.bankIfsc
                          ? ' · '
                          : ''}
                        {template.bankIfsc ? `IFSC: ${template.bankIfsc}` : ''}
                      </p>
                    )}
                    {template.upiId && (
                      <p className="font-mono text-[11px] text-slate-700">
                        UPI ID: {template.upiId}
                      </p>
                    )}
                  </>
                ) : (
                  <p className="text-[11px] text-slate-400">
                    Add your bank account, IFSC, or UPI details in Invoice Template settings.
                  </p>
                )}
              </div>
            )}

            {template.paymentTerms && (
              <div className="space-y-1">
                <p className="text-[11px] uppercase tracking-wider font-semibold text-slate-500">
                  Terms &amp; Remarks
                </p>
                <p className="text-[11px] text-slate-500 leading-relaxed whitespace-pre-line">
                  {template.paymentTerms}
                </p>
              </div>
            )}
          </div>

          <dl className="space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <dt className="text-slate-600">
                {showGst ? 'Taxable Professional Fees' : 'Professional Fees'}
              </dt>
              <dd className="font-mono tabular-nums text-slate-900">
                {formatCurrencyINR(invoice.subtotal)}
              </dd>
            </div>
            {showGst && (
              gstMode === 'igst' ? (
                <div className="flex items-center justify-between">
                  <dt className="text-slate-600">IGST ({invoice.gstRatePct}%)</dt>
                  <dd className="font-mono tabular-nums text-slate-800">
                    {formatCurrencyINR(invoice.gstAmount)}
                  </dd>
                </div>
              ) : (
                <>
                  <div className="flex items-center justify-between">
                    <dt className="text-slate-600">CGST ({cgstRate}%)</dt>
                    <dd className="font-mono tabular-nums text-slate-800">
                      {formatCurrencyINR(cgstAmount)}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between">
                    <dt className="text-slate-600">SGST ({sgstRate}%)</dt>
                    <dd className="font-mono tabular-nums text-slate-800">
                      {formatCurrencyINR(sgstAmount)}
                    </dd>
                  </div>
                </>
              )
            )}
            {(showGst || showTds) && (
              <div className="pt-2 border-t border-slate-200 flex items-center justify-between">
                <dt className="font-semibold text-slate-900">
                  {showGst
                    ? 'Gross Invoice Total (Incl. GST)'
                    : 'Total Bill Amount'}
                </dt>
                <dd className="font-mono tabular-nums font-semibold text-slate-900">
                  {formatCurrencyINR(invoice.totalAmount)}
                </dd>
              </div>
            )}
            {showTds && (
              <div className="flex items-center justify-between">
                <dt className="text-slate-600">
                  Less: TDS Deductible ({tdsSectionLabel} · {invoice.tdsRatePct}%)
                </dt>
                <dd className="font-mono tabular-nums text-amber-700">
                  − {formatCurrencyINR(invoice.tdsAmount)}
                </dd>
              </div>
            )}
            <div
              className={`pt-2.5 mt-1 border-t-2 flex items-center justify-between ${
                template.layout === 'modern'
                  ? 'px-3 py-2.5 rounded-lg bg-slate-50 border-t-0 border border-slate-200'
                  : ''
              }`}
              style={
                template.layout === 'modern'
                  ? undefined
                  : { borderTopColor: accent }
              }
            >
              <dt className="font-semibold text-slate-900 text-xs sm:text-sm">
                {showTds ? 'Net Cash Payable' : 'Total Amount Payable'}
              </dt>
              <dd
                className="font-mono tabular-nums font-bold text-base"
                style={{ color: accent }}
              >
                {formatCurrencyINR(
                  showTds ? invoice.netReceivable : invoice.totalAmount
                )}
              </dd>
            </div>
          </dl>
        </div>

        {/* Signatory & Footer Disclaimer */}
        {(template.showSignatory || template.footerNote) && (
          <div className="pt-4 border-t border-slate-200 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <p className="text-[11px] text-slate-500 max-w-sm">
              {template.footerNote}
            </p>
            {template.showSignatory && (
              <div className="sm:text-right shrink-0 space-y-1">
                <p className="text-[11px] text-slate-500">
                  For {template.companyName || 'Firm'}
                </p>
                <div className="h-6" aria-hidden="true" />
                <p className="text-xs font-semibold text-slate-900 border-t border-slate-300 pt-1 inline-block min-w-[160px]">
                  {template.signatoryName || 'Authorized Signatory'}
                </p>
                {template.signatoryTitle && (
                  <p className="text-[11px] text-slate-500">
                    {template.signatoryTitle}
                  </p>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </article>
  );
}
