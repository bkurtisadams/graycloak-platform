@echo off
rem emulators.bat - build the Gamma World functions and start the local emulators (auth, functions, Firestore).
rem Then open the game with ?emu=1, e.g.  http://localhost:8000/gamma-world/index.html?emu=1
rem Sign-in uses the Auth emulator: any made-up Google account works. Nothing touches the live project.
node "%~dp0scripts\build.mjs" || exit /b 1
pushd "%~dp0..\..\graycloak-adnd" || exit /b 1
call firebase emulators:start --only auth,functions,firestore
popd
