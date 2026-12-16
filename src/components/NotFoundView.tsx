import Link from "next/link";

export function NotFoundView() {
  return (
    <main
      style={{
        minHeight: "60vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "64px 24px",
        backgroundColor: "#f8fafc",
      }}
    >
      <div
        style={{
          maxWidth: "600px",
          textAlign: "center",
          background: "#ffffff",
          border: "1px solid #e2e8f0",
          borderRadius: "16px",
          padding: "48px 32px",
          boxShadow: "0 10px 30px rgba(15, 23, 42, 0.06)",
        }}
      >
        <p
          style={{
            color: "#0f766e",
            fontWeight: 700,
            textTransform: "uppercase",
            letterSpacing: "0.08em",
            fontSize: "13px",
            marginBottom: "10px",
          }}
        >
          404 — Page Not Found
        </p>
        <h1
          style={{
            fontFamily: "var(--font-lora), Georgia, serif",
            fontSize: "32px",
            color: "#0f172a",
            marginBottom: "14px",
          }}
        >
          We couldn&apos;t find that page
        </h1>
        <p
          style={{
            color: "#475569",
            lineHeight: 1.6,
            marginBottom: "28px",
          }}
        >
          The page you requested may have moved, contains invalid characters, or
          does not exist. Explore our urology treatments, read our clinical blog,
          or book a consultation with Dr. Rajesh Khosla.
        </p>
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            gap: "12px",
            justifyContent: "center",
          }}
        >
          <Link className="btn-appointment" href="/">
            Back to Home
          </Link>
          <Link
            href="/book-appointment/"
            style={{
              padding: "12px 22px",
              borderRadius: "8px",
              border: "1px solid #0f766e",
              color: "#0f766e",
              fontWeight: 600,
              textDecoration: "none",
            }}
          >
            Book Appointment
          </Link>
        </div>
      </div>
    </main>
  );
}
