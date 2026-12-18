# AquaSense AI – Production & Cloud Deployment Guide

This guide covers 4 deployment pathways for **AquaSense AI**, from instant 30-second live presentation links to permanent free cloud hosting and production government cloud infrastructure.

---

## Option 1: Free Cloud Hosting (Recommended for SIH Submissions)

### A. Deploy on Render (Free Tier, No Credit Card Required)
1. Push your repository to **GitHub** or **GitLab**.
2. Go to [render.com](https://render.com) and click **New + > Web Service**.
3. Connect your GitHub repository.
4. Render will automatically detect `render.yaml` or you can enter:
   - **Environment**: Python 3
   - **Build Command**: `pip install -r backend/requirements.txt gunicorn`
   - **Start Command**: `cd backend && gunicorn app.main:app -w 2 -k uvicorn.workers.UvicornWorker --bind 0.0.0.0:$PORT`
5. Click **Create Web Service**. Within 2-3 minutes, you will receive a permanent HTTPS URL:
   `https://aquasense-ai.onrender.com`

---

### B. Deploy on Railway
1. Install Railway CLI or go to [railway.app](https://railway.app).
2. Click **New Project > Deploy from GitHub repo**.
3. Railway automatically uses the included `Dockerfile` and binds to `$PORT`.
4. Go to **Settings > Generate Domain** to get your public URL.

---

### C. Deploy on Hugging Face Spaces (Free 16GB RAM for AI/ML Apps)
1. Create an account on [huggingface.co](https://huggingface.co).
2. Click **New Space > Select Docker Space SDK**.
3. Push your repository code to the Space's Git remote.
4. Hugging Face builds the Docker container and provides an instant live URL with SSL.

---

## Option 2: Instant 30-Second Public URL (Best for Live Hackathon Jury Demos)

If you are already running the app locally on your laptop (`http://localhost:8000`) and need an instant public HTTPS link to show the jury on their phones or laptops:

### Using Cloudflare Tunnels (Free, No Account Needed, No Bandwidth Limits)
```bash
# In a new terminal window:
winget install Cloudflare.cloudflared
cloudflared tunnel --url http://localhost:8000
```
*Cloudflare will print a secure public link like `https://random-word-name.trycloudflare.com` that anyone can open anywhere in the world.*

### Or Using Localtunnel
```bash
npx localtunnel --port 8000
```

### Or Using Ngrok
```bash
ngrok http 8000
```

---

## Option 3: Production Docker Deployment (AWS / GCP / Azure)

### Local Docker Build
```bash
# From the project root:
docker-compose up --build
```
The application will be accessible at `http://localhost:8000`.

### Deploy to Google Cloud Run (Serverless Container)
```bash
gcloud auth login
gcloud builds submit --tag gcr.io/PROJECT_ID/aquasense-ai
gcloud run deploy aquasense-ai \
  --image gcr.io/PROJECT_ID/aquasense-ai \
  --platform managed \
  --region asia-south1 \
  --allow-unauthenticated \
  --port 8000
```

---

## Option 4: Linux VPS / Ubuntu Server (Nginx + Systemd)

1. **Clone repository**:
   ```bash
   git clone <repo-url> /var/www/aquasense-ai
   cd /var/www/aquasense-ai
   python3 -m venv venv
   source venv/bin/activate
   pip install -r backend/requirements.txt gunicorn
   ```

2. **Create Systemd Service (`/etc/systemd/system/aquasense.service`)**:
   ```ini
   [Unit]
   Description=AquaSense AI Service
   After=network.target

   [Service]
   User=www-data
   WorkingDirectory=/var/www/aquasense-ai/backend
   ExecStart=/var/www/aquasense-ai/venv/bin/gunicorn app.main:app -w 4 -k uvicorn.workers.UvicornWorker --bind 127.0.0.1:8000
   Restart=always

   [Install]
   WantedBy=multi-user.target
   ```

3. **Configure Nginx Reverse Proxy (`/etc/nginx/sites-available/aquasense`)**:
   ```nginx
   server {
       listen 80;
       server_name aquasense.yourdomain.gov.in;

       location / {
           proxy_pass http://127.0.0.1:8000;
           proxy_set_header Host $host;
           proxy_set_header X-Real-IP $remote_addr;
           proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
           proxy_set_header X-Forwarded-Proto $scheme;
       }
   }
   ```
4. Enable and start:
   ```bash
   sudo systemctl enable --now aquasense
   sudo systemctl restart nginx
   sudo certbot --nginx -d aquasense.yourdomain.gov.in
   ```
