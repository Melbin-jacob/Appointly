// src/components/layout/Footer.tsx
export default function Footer({ businessName }: { businessName: string }) {
  return (
    <footer className="border-t border-parchment py-8 mt-4">
      <div className="max-w-3xl mx-auto px-5 flex flex-col sm:flex-row items-center justify-between gap-3">
        <p className="text-xs font-body text-mist text-center">
          © {new Date().getFullYear()} {businessName}. Booking powered by{' '}
          <a href="/" className="text-gold hover:text-gold-dark transition-colors font-medium">
            Appointly
          </a>
        </p>
        <div className="flex gap-4">
          <a href="/privacy" className="text-xs text-mist hover:text-ink transition-colors font-body">Privacy</a>
          <a href="/terms"   className="text-xs text-mist hover:text-ink transition-colors font-body">Terms</a>
        </div>
      </div>
    </footer>
  );
}
