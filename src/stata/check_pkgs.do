clear all
set more off
foreach pkg in reghdfe ftools sfpanel winsor2 estout {
    capture which `pkg'
    if _rc == 0 {
        di "STATA_PKG_OK: `pkg'"
    }
    else {
        di "STATA_PKG_MISSING: `pkg'"
    }
}
exit, clear
