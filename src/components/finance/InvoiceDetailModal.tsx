import { Download, Palette, Printer, X } from 'lucide-react';
import {
  ClientInvoice,
  ClientSite,
  ComplianceConfig,
  InvoiceStatus,
  InvoiceTemplate,
} from '../../types';
import { formatCurrencyINR } from '../../utils/calculations';
import { exportClientInvoicePdf } from '../../utils/pdfExport';
import { InvoiceDocumentPreview } from './InvoiceDocumentPreview';

interface InvoiceDetailModalProps {
  invoice: ClientInvoice | null;
  client?: ClientSite;
  template: InvoiceTemplate;
  complianceConfig?: ComplianceConfig;
  onClose: () => void;
  onUpdateStatus: (invoiceId: string, status: InvoiceStatus) => Promise<void>;
  onCustomizeTemplate?: () => void;
}

export function InvoiceDetailModal({
  invoice,
  client,
  template,
  complianceConfig,
  onClose,
  onUpdateStatus,
  onCustomizeTemplate,
}: InvoiceDetailModalProps) {
  if (!invoice) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/45 overflow-y-auto print:static print:p-0 print:bg-white"
      role="dialog"
      aria-modal="true"
      aria-labelledby="gst-invoice-modal-title"
    >
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl w-full max-w-3xl shadow-xl overflow-hidden my-6 print:border-0 print:shadow-none print:my-0 print:max-w-none">
        {/* Top Modal Action Bar */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 bg-slate-50/70 dark:bg-slate-800/55 print:hidden">
          <div>
            <h2
              id="gst-invoice-modal-title"
              className="text-sm font-semibold text-slate-900 dark:text-slate-100"
            >
              {template.invoiceTitle || 'Tax Invoice'} · {invoice.invoiceNumber}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              SAC {template.sacCode || '998221'} · {template.companyName}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {onCustomizeTemplate && (
              <button
                type="button"
                onClick={onCustomizeTemplate}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-blue-700 dark:text-blue-300 bg-blue-50 border border-blue-200 dark:border-blue-400/30 rounded-lg hover:bg-blue-100 transition-colors whitespace-nowrap"
              >
                <Palette className="w-3.5 h-3.5" />
                Customize Template
              </button>
            )}
            <button
              type="button"
              data-testid="modal-download-invoice-pdf-btn"
              onClick={() =>
                exportClientInvoicePdf(invoice, client, template, complianceConfig)
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Download PDF
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" />
              Print
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close tax invoice preview"
              className="p-1.5 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white rounded-md"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Branded Printable Tax Invoice Sheet */}
        <div className="p-5 sm:p-6 bg-slate-100/60 print:p-0 print:bg-white">
          <InvoiceDocumentPreview
            invoice={invoice}
            client={client}
            template={template}
            complianceConfig={complianceConfig}
          />
        </div>

        {/* Footer Settlement Action */}
        <div className="px-6 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/55 flex flex-wrap items-center justify-between gap-3 print:hidden">
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            {template.signatoryName || 'Authorized Signatory'} ·{' '}
            {template.companyName}
          </span>
          <div className="flex items-center gap-2">
            {invoice.status === 'draft' && (
              <button
                type="button"
                onClick={async () => {
                  await onUpdateStatus(invoice.id, 'sent');
                  onClose();
                }}
                className="px-3.5 py-2 text-xs font-medium text-slate-800 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800/70"
              >
                Mark Sent
              </button>
            )}
            {(invoice.status === 'sent' || invoice.status === 'overdue') && (
              <button
                type="button"
                onClick={async () => {
                  await onUpdateStatus(invoice.id, 'paid');
                  onClose();
                }}
                className="px-4 py-2 text-xs font-medium text-white bg-slate-900 dark:bg-blue-600 rounded-lg hover:bg-slate-800 dark:hover:bg-blue-700"
              >
                Record Payment ({formatCurrencyINR(invoice.netReceivable)})
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800/70"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
