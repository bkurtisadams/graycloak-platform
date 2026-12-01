@echo off
rem deploy.bat - build the Gamma World functions and deploy them (codebase "gamma-world").
rem Run from anywhere:  C:\graycloak-platform\gamma-world\functions\deploy.bat
rem Deploy the security rules too the first time (they add the gw* collections):  deploy.bat --rules
rem Other arguments go to firebase, e.g.  deploy.bat --debug
node "%~dp0scripts\build.mjs" || exit /b 1
pushd "%~dp0..\..\graycloak-adnd" || exit /b 1
if /i "%~1"=="--rules" (
  shift
  call firebase deploy --only functions:gamma-world,firestore:rules
) else (
  call firebase deploy --only functions:gamma-world %*
)
set RESULT=%ERRORLEVEL%
popd
exit /b %RESULT%
