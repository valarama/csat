# Black Screen Troubleshooting Guide

If you're seeing a black screen when you visit `http://localhost:3000`, follow these steps:

## Quick Fixes (Try These First)

### 1. **Hard Refresh Browser Cache**
The most common cause of a black screen is cached assets. Perform a hard refresh:

- **Windows/Linux**: Press `Ctrl + Shift + R`
- **Mac**: Press `Cmd + Shift + R`

Alternatively:
- Open Developer Tools: Press `F12`
- Right-click the refresh button (circular arrow) in the browser toolbar
- Select "Empty cache and hard refresh"

### 2. **Check Browser Console for Errors**
1. Open Developer Tools: Press `F12`
2. Click on the "Console" tab
3. Look for any red error messages
4. **Screenshot or copy the errors** and check them against the list below

### 3. **Verify Server is Running**
Check that `npm start` is still running:
```bash
ps aux | grep "react-scripts start"
```

If not running, restart with: `npm start`

## Diagnostic Checks

### Check If Server is Responding
Open your browser and visit: `http://localhost:3000/diagnostic.html`

This page will show you:
- ✓ If JavaScript is working
- ✓ If LocalStorage is available
- ✓ Current theme state
- ✓ CSS information

### Check Network in DevTools
1. Press `F12` to open Developer Tools
2. Go to "Network" tab
3. Refresh the page
4. Look for any red (failed) requests
5. **Common issues**:
   - `bundle.js` returning 404 or 500 error
   - CSS files not loading
   - Script files timing out

## Common Problems & Solutions

### Problem: "Cannot find module" or JS errors in console

**Solution**: Clear node_modules and reinstall
```bash
cd /home/appadmin/csat_survey
rm -rf node_modules package-lock.json
npm install --legacy-peer-deps
npm start
```

### Problem: Port 3000 is already in use

**Solution**: Kill the process and restart
```bash
lsof -i :3000
# Find the PID and kill it
kill -9 <PID>
npm start
```

### Problem: CSS not loading (page has text but no styling)

**Solution**: This means JavaScript is running but styles aren't applied
- Clear browser cache (Ctrl+Shift+R)
- Check that `tailwindcss-animate` is installed:
  ```bash
  npm list tailwindcss-animate
  ```
- Restart `npm start`

### Problem: Nothing loads, completely blank with black background

**Possible causes**:
1. Browser cache (see "Hard Refresh" above)
2. JavaScript error preventing React from rendering
3. CSS variables not initialized

**Solutions**:
- Try a different browser
- Check browser console for errors (F12 → Console)
- Verify server with `/diagnostic.html`
- Check that your internet connection isn't blocking the page

### Problem: Page appears briefly then goes black

**Solution**: This suggests a React error during rendering
- Open console (F12 → Console)
- Look for red error messages
- Common causes:
  - Missing API responses (check if backend server is running)
  - Component rendering errors
  - Infinite loops

## Backend Server Check

The app relies on a backend API at `http://localhost:3001` (or wherever your backend is running).

Check if backend is running:
```bash
ps aux | grep "node server.js"
```

If not running, start it:
```bash
cd /home/appadmin
node server.js
```

## Advanced Diagnostics

### Check if React is in the bundle
In browser console, run:
```javascript
console.log(typeof React !== 'undefined' ? 'React loaded' : 'React not found');
```

### Check if app mounted to DOM
In browser console, run:
```javascript
console.log(document.getElementById('root').innerHTML);
```

If it's empty, React didn't render.

### Check CSS variables
In browser console, run:
```javascript
const root = document.documentElement;
const styles = getComputedStyle(root);
console.log('Background:', styles.getPropertyValue('--background'));
console.log('Foreground:', styles.getPropertyValue('--foreground'));
```

## Still Not Working?

If none of the above work:

1. **Collect diagnostic information**:
   - Run: `npm start 2>&1 | tee /tmp/npm_output.log`
   - Wait 10 seconds, then visit `http://localhost:3000`
   - Save the output and share the logs

2. **Check system resources**:
   ```bash
   free -h  # Check available memory
   df -h    # Check disk space
   ```

3. **Try a fresh clone**:
   - The project might have corrupted files
   - Back up your current work
   - Clone/copy the project again

## Contact

If you're still having issues:
- Visit the diagnostic page: `http://localhost:3000/diagnostic.html`
- Check browser console (F12 → Console) for detailed error messages
- Share those error messages for debugging
