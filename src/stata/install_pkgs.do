clear all
set more off
foreach pkg in ftools reghdfe sfpanel winsor2 estout {
    capture which `pkg'
    if _rc != 0 {
        capture noisily ssc install `pkg', replace
    }
    capture which `pkg'
    if _rc == 0 {
        di "STATA_PKG_INSTALLED: `pkg'"
    }
    else {
        di "STATA_PKG_FAILED: `pkg'"
    }
}
exit, clear
