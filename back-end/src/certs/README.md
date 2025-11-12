# SSL Certificates for Local Development

This directory contains SSL certificates for running the application over HTTPS/WSS in development.

## 📁 Files

- `localhost.conf` - OpenSSL configuration file for generating localhost certificates
- `generate-cert.ps1` - PowerShell script to generate SSL certificates
- `trust-certificate.ps1` - PowerShell script to trust the certificate in Windows
- `server.key` - Private key (generated)
- `server.crt` - SSL certificate (generated)

## 🚀 Quick Start

### Step 1: Generate Certificate

Open PowerShell in this directory and run:

```powershell
.\generate-cert.ps1
```

This will create `server.key` and `server.crt` files.

### Step 2: Trust Certificate (Run as Administrator)

Right-click PowerShell → "Run as Administrator", then:

```powershell
cd D:\FPTU\SDN302\SDN302_prj\back-end\src\certs
.\trust-certificate.ps1
```

This installs the certificate to Windows Trusted Root Certification Authorities.

### Step 3: Enable SSL in Application

Edit `back-end/.env`:

```properties
USE_SSL=true
```

### Step 4: Update Front-end Configuration

Create or edit `front-end/.env`:

```properties
REACT_APP_API_URL=https://localhost:9999
```

### Step 5: Restart Servers

```powershell
# Back-end
cd back-end
npm start

# Front-end (new terminal)
cd front-end
npm start
```

## 🔒 Security Notes

### Development Only
⚠️ **These are self-signed certificates for development only!**
- Do NOT use in production
- Do NOT commit private keys to version control
- Generate new certificates periodically (they expire in 365 days)

### Production
For production, use certificates from a trusted Certificate Authority:
- Let's Encrypt (Free)
- DigiCert
- Comodo
- GoDaddy

## 🛠️ Troubleshooting

### Certificate Not Trusted in Browser

1. **Clear Browser Cache**
   - Chrome: Settings → Privacy → Clear browsing data
   - Firefox: Options → Privacy → Clear Data

2. **Restart Browser**
   - Close ALL browser windows
   - Reopen browser

3. **Check Certificate Installation**
   ```powershell
   # Open Certificate Manager
   certmgr.msc
   ```
   - Navigate to: Trusted Root Certification Authorities → Certificates
   - Look for "localhost" certificate

### "NET::ERR_CERT_AUTHORITY_INVALID" Error

If you still see this error:

1. In Chrome, type: `chrome://flags/#allow-insecure-localhost`
2. Enable "Allow invalid certificates for resources loaded from localhost"
3. Restart Chrome

### PowerShell Execution Policy Error

If you get "cannot be loaded because running scripts is disabled":

```powershell
# Run as Administrator
Set-ExecutionPolicy -ExecutionPolicy RemoteSigned -Scope CurrentUser
```

## 📝 Manual Certificate Generation (Alternative)

If scripts don't work, generate manually:

```powershell
# Generate private key and certificate
openssl req -x509 -nodes -days 365 -newkey rsa:2048 `
  -keyout server.key `
  -out server.crt `
  -config localhost.conf

# Trust certificate (Windows)
# 1. Double-click server.crt
# 2. Click "Install Certificate"
# 3. Select "Local Machine"
# 4. Choose "Place all certificates in the following store"
# 5. Browse → "Trusted Root Certification Authorities"
# 6. Click "OK" → "Finish"
```

## 🔄 Regenerating Certificates

Certificates expire after 365 days. To regenerate:

```powershell
# Delete old certificates
Remove-Item server.key, server.crt -ErrorAction SilentlyContinue

# Generate new ones
.\generate-cert.ps1

# Trust new certificate
.\trust-certificate.ps1
```

## 📱 Testing HTTPS

After setup, test with:

```powershell
# Test back-end
curl https://localhost:9999/api

# Or in browser
https://localhost:9999
```

## 🌐 Cross-Device Testing

To test on mobile devices or other computers on the same network:

1. Find your local IP:
   ```powershell
   ipconfig
   # Look for IPv4 Address (e.g., 192.168.1.100)
   ```

2. Update `localhost.conf` to include your IP:
   ```
   [alt_names]
   DNS.1 = localhost
   IP.1 = 127.0.0.1
   IP.2 = 192.168.1.100  # Add your IP
   ```

3. Regenerate certificate
4. Access from other device: `https://192.168.1.100:9999`

## 📚 Additional Resources

- [OpenSSL Documentation](https://www.openssl.org/docs/)
- [Let's Encrypt](https://letsencrypt.org/) - Free SSL for production
- [mkcert](https://github.com/FiloSottile/mkcert) - Alternative tool for local certificates
