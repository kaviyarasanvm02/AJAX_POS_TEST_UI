import React, { useContext, useEffect, useState } from "react";
import { Card, CardBody, Row, Col, CustomInput } from "reactstrap";
import SalesEmployeeDropdown from "../../../components/SalesEmployeeDropdown.js";
import OneTimeCustomerPopover from "../../../components/OneTimeCustomerPopup/index.js";

import { UserPermissionsContext } from "../../../../contexts/UserPermissionsContext.js";
import { SalesContext } from "./../context/SalesContext.js";
import { getCustomerInfo } from "../../../../helper/customer.js";

const AdditionalDetailsCard = ({ setWarningMsg, setIsOneTimeCustomer: setIsOneTimeCustomerProp, setIsCODCustomer: setIsCODCustomerProp }) => {
  const { userSessionLog, getLocationBasedDefaultCardCode } = useContext(UserPermissionsContext);

  const { setSalesCustomer, setCustomerAddress, isOneTimeCustomer, setIsOneTimeCustomer: setIsOneTimeCustomerCtx,
    isCODCustomer, setIsCODCustomer: setIsCODCustomerCtx, oneTimeCustomerDetails, setOneTimeCustomerDetails,
    salesHeader, setSalesHeader, setBulkOneTimeCustomerDetails, 
    setInvoiceResponse, setIsGrossPriceEnabled, setSalesEmployeeDiscountLimit } = useContext(SalesContext);

  const setIsOneTimeCustomer = setIsOneTimeCustomerProp || setIsOneTimeCustomerCtx;
  const setIsCODCustomer = setIsCODCustomerProp || setIsCODCustomerCtx;

  // To use local state vars. instead of `context`
  // const [isOneTimeCustomer, setIsOneTimeCustomer] = useState(true);
  // const [oneTimeCustomerDetails, setOneTimeCustomerDetails] = useState({});
  
  /**
   * Get OTC & COD Customer Customer Name & Credit Limit details
   */
  useEffect(() => {
    const getCustomer = async (cardCode) => {
      try {
        const customerInfo = await getCustomerInfo(cardCode);
        if(customerInfo) {
          const { CardName, CreditLimit, AvailableBalance, LicTradNum, Cellular, IsGrossPriceList } = customerInfo[0];

          // Add Cust. Name, Credit Limit & Available Bal. to OTC
          setBulkOneTimeCustomerDetails({CardName, CreditLimit, AvailableBalance, 
            LicTradNum, Cellular, IsGrossPriceList });
          setIsGrossPriceEnabled(IsGrossPriceList === 'Y');
          console.log(`[PriceMode] Card1.js getCustomer: ${cardCode} | IsGrossPriceList: ${IsGrossPriceList} | Mode: ${IsGrossPriceList === 'Y' ? 'GROSS' : 'NET'}`);
        }
      }
      catch(err) {
        setWarningMsg(err);
      }
    }

    if(isOneTimeCustomer) {
      const cardCode = getLocationBasedDefaultCardCode(isCODCustomer);
      if(cardCode) {
        getCustomer(cardCode);
      }
    }
  }, [isOneTimeCustomer, isCODCustomer]);

  /**
   * Set default Sales Employee for the current user
   **/
  useEffect(() => {
    if(userSessionLog.userSalesEmployeeCode) {
      setSalesHeader("SalesPersonCode", userSessionLog.userSalesEmployeeCode);
    }
  }, [userSessionLog.userSalesEmployeeCode]);

  return (
    <>
    <Card className="px-md-2 px-lg-3 pt-sm-3 pb-2 mt-0 mb-3 shadow">
      <Row>
        <Col sm="12">
          <OneTimeCustomerPopover
            checkboxLabel="One-Time / COD Customer"
            enableCODCustomer={true}
            popoverPlacement={"bottom"}
            isOneTimeCustomer={isOneTimeCustomer}
            setIsOneTimeCustomer={setIsOneTimeCustomer}
            isCODCustomer={isCODCustomer}
            setIsCODCustomer={setIsCODCustomer}
            oneTimeCustomerDetails={oneTimeCustomerDetails}
            setOneTimeCustomerDetails={setOneTimeCustomerDetails}
            setCustomer={setSalesCustomer} // to remove selected Customer when OTC checkbox is checked
            setCustomerAddress={setCustomerAddress} // to remove selected Customer's Address when OTC checkbox is checked
            setInvoiceResponse={setInvoiceResponse} // to rest current Invoice Response when OTC info are entered
          />
        </Col>
        <Col sm="12">
          <SalesEmployeeDropdown
            label={"Sales Employee"}
            propName={"SalesPersonCode"}
            value={salesHeader?.SalesPersonCode}
            handleChange={setSalesHeader}
            onSelect={(rec) => setSalesEmployeeDiscountLimit(rec.SalesDisc)}
            userCode={userSessionLog.userName}
            storeLocation={userSessionLog.storeLocation}
          />
        </Col>
      </Row>
    </Card>
    </>
  )
}

export default AdditionalDetailsCard;