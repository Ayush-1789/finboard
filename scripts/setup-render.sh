#!/bin/bash

# Setup script for Render.com deployment

echo "╔════════════════════════════════════════════════════════════╗"
echo "║     FinBoard WebSocket - Render.com Setup                 ║"
echo "╚════════════════════════════════════════════════════════════╝"
echo ""

# Colors
GREEN='\033[0;32m'
BLUE='\033[0;34m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
NC='\033[0m' # No Color

echo -e "${BLUE}[1/5]${NC} Checking prerequisites..."

# Check if git is installed
if ! command -v git &> /dev/null; then
    echo -e "${RED}✗${NC} Git is not installed"
    exit 1
fi
echo -e "${GREEN}✓${NC} Git is installed"

# Check if we're in a git repository
if ! git rev-parse --git-dir > /dev/null 2>&1; then
    echo -e "${YELLOW}⚠${NC} Not a git repository. Initializing..."
    git init
    echo -e "${GREEN}✓${NC} Git repository initialized"
else
    echo -e "${GREEN}✓${NC} Git repository found"
fi

echo ""
echo -e "${BLUE}[2/5]${NC} Checking deployment files..."

# Check if render.yaml exists
if [ -f "render.yaml" ]; then
    echo -e "${GREEN}✓${NC} render.yaml found"
else
    echo -e "${RED}✗${NC} render.yaml not found"
    exit 1
fi

# Check if server files exist
if [ -f "server/websocket-server.js" ]; then
    echo -e "${GREEN}✓${NC} WebSocket server found"
else
    echo -e "${RED}✗${NC} WebSocket server not found"
    exit 1
fi

echo ""
echo -e "${BLUE}[3/5]${NC} Checking git status..."

# Check if there are uncommitted changes
if [[ -n $(git status -s) ]]; then
    echo -e "${YELLOW}⚠${NC} You have uncommitted changes"
    echo ""
    echo -e "${YELLOW}Would you like to commit them now? (y/n)${NC}"
    read -r response
    if [[ "$response" =~ ^([yY][eE][sS]|[yY])$ ]]; then
        git add .
        echo -e "${YELLOW}Enter commit message:${NC}"
        read -r commit_message
        git commit -m "$commit_message"
        echo -e "${GREEN}✓${NC} Changes committed"
    fi
else
    echo -e "${GREEN}✓${NC} No uncommitted changes"
fi

echo ""
echo -e "${BLUE}[4/5]${NC} Checking remote repository..."

# Check if remote exists
if git remote | grep -q "origin"; then
    REMOTE_URL=$(git remote get-url origin)
    echo -e "${GREEN}✓${NC} Remote repository: $REMOTE_URL"
else
    echo -e "${YELLOW}⚠${NC} No remote repository configured"
    echo -e "${YELLOW}Please add your GitHub repository:${NC}"
    echo -e "   git remote add origin https://github.com/username/repo.git"
fi

echo ""
echo -e "${BLUE}[5/5]${NC} Next steps..."
echo ""
echo -e "${GREEN}Your project is ready for Render deployment!${NC}"
echo ""
echo -e "${YELLOW}Follow these steps:${NC}"
echo ""
echo -e "1. Push to GitHub:"
echo -e "   ${BLUE}git push origin main${NC}"
echo ""
echo -e "2. Go to Render.com:"
echo -e "   ${BLUE}https://render.com${NC}"
echo ""
echo -e "3. Create account (free, no credit card)"
echo ""
echo -e "4. Click 'New +' → 'Blueprint'"
echo ""
echo -e "5. Connect your GitHub repository"
echo ""
echo -e "6. Render will detect render.yaml and deploy automatically"
echo ""
echo -e "7. After deployment, get your WebSocket URL:"
echo -e "   ${GREEN}wss://finboard-websocket.onrender.com${NC}"
echo ""
echo -e "8. Update Vercel environment variable:"
echo -e "   ${BLUE}NEXT_PUBLIC_WS_URL=wss://your-service.onrender.com${NC}"
echo ""
echo -e "9. Redeploy Vercel app"
echo ""
echo -e "${GREEN}✓${NC} Read ${BLUE}RENDER_DEPLOYMENT.md${NC} for detailed instructions"
echo ""
echo "╔════════════════════════════════════════════════════════════╗"
echo "║  Setup Complete! Ready to deploy to Render.com            ║"
echo "╚════════════════════════════════════════════════════════════╝"
